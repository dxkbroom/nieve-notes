# 03. Typed interpolated literals

Part of the [strings proposal](00-overview.md). Previous: [02 interpolation](02-interpolation.md).
Next: [04 text types](04-text-types.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.

## Examples

### A type before an interpolated string

```nieve
function find_user(_ id: Int, _ name: String) -> Sql {
    Sql "SELECT * FROM users WHERE id = \(id) AND name = \(name)"
}

function card(_ title: String, _ body: Html) -> Html {
    Html """
        <article>
          <h1>\(title)</h1>
          \(body)
        </article>
        """
}

function release_note(_ version: String, _ author: Markdown) -> Markdown {
    Markdown "# Release \(version)\nBy \(author)"
}
```

- `Sql "...\(id)..."` is the interpolation analogue of `Set [a, b]`. The prefix names the type that
  is built; the brackets or quotes say how.
- `\(name)` in `Sql` is not text. The `Sql` builder turns a `String` into a bound parameter, so the
  statement text stays `... name = ?` with `name` carried beside it.
- `\(title)` in `Html` is escaped, because `title` is a `String`. `\(body)` is not, because `body`
  is already `Html`.
- `\(author)` in `Markdown` is raw, because `author` is `Markdown`. A `String` would have its
  Markdown characters escaped.

### The pairing with collection literals

| | Collections ([control flow 08](../control-flow/08-collections.md)) | Text |
| :--- | :--- | :--- |
| Literal | `Set [10, 20]` | `Sql "id = \(id)"` |
| Trait | `FromElements` | `FromInterpolation` |
| Lang role | `from_elements` | `from_interpolation` |
| Without prefix | `Vec` (the `default_elements` type) | `String` (the `default_text_literal` type) |
| Hand-off | one `Vec<Element>` to `from_elements` | `begin`, then parts, then `finish` |
| Annotation picks the type | for storage, yes | no |

### Declaring a target

This is the whole contract. It is the same trait that `String` implements for itself.

```nieve
#[compiler::lang("interpolation_builder")]
pub trait InterpolationBuilder {
    function append_literal(var self, _ text: String) -> Unit;
}

#[compiler::lang("from_interpolation")]
pub trait FromInterpolation {
    type Builder: InterpolationBuilder;
    effect Build;

    function begin(literal_length: Int, interpolations: Int) -> Builder;
    function finish(_ builder: Builder) -> Self effects Build;
}
```

A target for SQL, in full:

```nieve
pub enum SqlValue {
    Text(String),
    Number(Int),
}

pub struct Sql {
    text: String,
    binds: Vec<SqlValue>,
}

pub struct SqlBuilder {
    var text: String,
    var binds: Vec<SqlValue>,
}

pub impl InterpolationBuilder for SqlBuilder {
    function append_literal(var self, _ text: String) -> Unit {
        self.text = concat(self.text, text);
    }
}

pub impl FromInterpolation for Sql {
    type Builder = SqlBuilder;
    effect Build = ;

    function begin(literal_length: Int, interpolations: Int) -> SqlBuilder {
        SqlBuilder(text: "", binds: [])
    }

    function finish(_ builder: SqlBuilder) -> Sql {
        Sql(text: builder.text, binds: builder.binds)
    }
}

pub impl interpolate for SqlBuilder {
    function interpolate(var self, _ value: String) -> Unit {
        self.text = concat(self.text, "?");
        self.binds.push(SqlValue::Text(value));
    }

    function interpolate(var self, _ value: Int) -> Unit {
        self.text = concat(self.text, "?");
        self.binds.push(SqlValue::Number(value));
    }

    function interpolate(var self, _ fragment: Sql) -> Unit {
        self.text = concat(self.text, fragment.text);
        for bind in fragment.binds {
            self.binds.push(bind);
        }
    }
}
```

The block above and the hand-lowered `find_user` checks at `017ce1d` (`snippets/builder_target.nv`),
with `interpolate`, `InterpolationBuilder` and `FromInterpolation` declared locally as stand-ins.
Nothing in it is special to the compiler: the trait requirements, the overloads, and the labels are
all declarations. The `Html` block below uses the proposed `StringBuilder` API from
[04](04-text-types.md#stringbuilder) and is not checked yet.

### An escaping target

```nieve
pub struct Html {
    markup: String,
}

pub struct HtmlBuilder {
    var markup: StringBuilder,
}

pub impl InterpolationBuilder for HtmlBuilder {
    function append_literal(var self, _ text: String) -> Unit {
        self.markup.append(text);
    }
}

pub impl FromInterpolation for Html {
    type Builder = HtmlBuilder;
    effect Build = ;

    function begin(literal_length: Int, interpolations: Int) -> HtmlBuilder {
        HtmlBuilder(markup: StringBuilder::new(capacity: add(literal_length, multiply(16, interpolations))))
    }

    function finish(_ builder: HtmlBuilder) -> Html {
        Html(markup: builder.markup.build())
    }
}

pub impl interpolate for HtmlBuilder {
    function interpolate(var self, _ text: String) -> Unit {
        escape_html(text, into: &self.markup);
    }

    function interpolate(var self, _ html: Html) -> Unit {
        self.markup.append(html.markup);
    }

    function interpolate<T>(var self, _ value: T) -> Unit when T: Display {
        let text = "\(value)";
        escape_html(text, into: &self.markup);
    }
}
```

Overload choice makes `Html` the more specific parameter type, so `\(body)` with an `Html` value is
never escaped twice, and `String` beats the generic `Display` overload. Because the builder owns the
overloads, no value type can bypass the escape. That is why the builder, not the value, is the
receiver ([02](02-interpolation.md#meaning), rule 9).

## Rules

### Lowering

1. **Decided.** Type-prefixed interpolated literals mirror `Set [..]` through a `FromInterpolation`
   trait.
2. **Proposed.** `T "text \(a) text \(b, label: x)"` lowers to this, for the type `T` in the prefix:

```nieve unchecked
{
    var $b = T::begin(literal_length: 10, interpolations: 2);
    $b.append_literal("text ");
    interpolate(&$b, a);
    $b.append_literal(" text ");
    interpolate(&$b, b, label: x);
    T::finish($b)
}
```

3. **Proposed.** `T` must implement `FromInterpolation` with a `Builder` that implements
   `InterpolationBuilder`. The language item roles are `from_interpolation`,
   `interpolation_builder` and `interpolate`, and the associated names `begin`, `finish`,
   `append_literal` are declared by the trait, not by the checker. A user trait named the same does
   nothing.
4. **Proposed.** Text parts reach the builder already decoded: escapes are processed, a multiline
   margin is removed, line breaks are `\n`. An empty part is skipped.
5. **Proposed.** `Build` is an associated effect. A target whose `finish` can fail declares
   `effect Build = throws Invalid;` and the literal expression throws `Invalid`. `String`, `Html`
   and `Sql` above declare the empty set. Constants and default arguments accept only targets whose
   `Build` is empty.
6. **Proposed.** Generic targets spell their arguments: `Tagged<Int> "...\(x)"`. Arguments are never
   inferred from the interpolated values, the same rule as `#:Name<T>(...)`
   (`docs/typed_literals.md` §2).
7. **Proposed.** A target type comes only from the prefix or from the default. An annotation, a
   parameter type, or a return type does not choose it: `let q: Sql = "id = \(id)"` is
   `binding_type` with the fix "write `Sql "..."`". This is the no-implicit-interpretation rule of
   `docs/typed_literals.md` §1 applied to text.

### How it meets literal callables

8. **Proposed.** Two mechanisms use the same prefix syntax and never mix.

| Written | Needs | Runs | Receives |
| :--- | :--- | :--- | :--- |
| `T "plain"` | a visible `literal` returning `T` | at compile time | a `TextLiteral` |
| `T "a \(x)"` | `T: FromInterpolation` | at run time | decoded parts and values |
| `#:name("a \(x)")` | nothing; it is an error | | |

9. **Proposed.** For `T "plain"`: a visible `literal` returning `T` wins. If there is none and `T`
   implements `FromInterpolation`, the checker lowers it as a literal with zero interpolations:
   `begin`, one `append_literal`, `finish`. So a target never needs to declare a `literal` only to
   accept text with no holes. If neither exists, it is the existing `nv::semantic::unknown_literal`.
10. **Proposed.** For `T "a \(x)"` without `FromInterpolation` on `T` the error is
    `nv::semantic::interpolation_target`: "`T` cannot be built from an interpolated literal". If
    `T` has a `literal` callable the message adds "literal callables run at compile time and cannot
    take `\(...)`; implement `FromInterpolation`". The fix offered is to declare the impl.
11. **Proposed.** `#:name("a \(x)")` and any literal-callable invocation with an interpolated
    argument is `nv::semantic::literal_argument`, the existing code for a bad literal argument. A
    literal receives source text, and an interpolation is a run-time value. A tagged-template style
    callable that receives syntax is the macro direction of `docs/comptime.md`, which this batch
    does not open.
12. **Proposed.** A type with both a `literal` and a `FromInterpolation` impl must give the same
    value for text with no holes through either path. The checker cannot verify it. The
    documentation states the rule, and the `literal` is the optimized form: it runs at compile time,
    so a constant result costs nothing at run time.
13. **Proposed.** The bundled targets are `String` and `Markdown`. `Bytes` is not a target, because
    byte strings do not interpolate. `Markdown` backslash-escapes `\`, a backtick, `*`, `_`, `[`,
    `]`, `<`, `>`, `&`, `~` and `|` wherever they appear in interpolated `String` and `Display`
    values, and a leading `#`, `-`, `+` or `digits.` at the start of a line. It writes `Markdown`
    values raw, as the example above shows. The set is part of the target and is documented with it.
    `Char` and `Grapheme` interpolate into `String` and `Markdown` through `Display`.

### Segment validation

14. **Proposed.** A target may check its fixed text at compile time, so a malformed fragment is a
    diagnostic in the editor rather than a failure at run time. It does that by implementing an
    optional trait:

```nieve unchecked
#[compiler::lang("interpolation_segments")]
pub trait InterpolationSegments: FromInterpolation {
    #[meta::comptime]
    function check_segment(
        _ text: nv::lang::literals::TextLiteral,
        at position: SegmentPosition,
    ) -> Unit throws SegmentError;
}

pub enum SegmentPosition {
    Only,
    First,
    Between,
    Last,
}

pub struct SegmentError {
    message: String,
    start: Int,
    length: Int,
}
```

15. **Proposed.** The checker runs `check_segment` once per text part, with the part's position
    among its neighbours, and reports a thrown `SegmentError` at `start` for `length` decoded
    characters. It maps that range back to the source through the literal's escape map, which is
    built while decoding (the "source mapping" of `docs/typed_literals.md` §4). A part inside an
    escape or across a margin maps to the closest source range. `Only` is a literal with no holes.
16. **Proposed.** `check_segment` runs under the evaluator, so it follows the evaluation rules in
    [07](07-comptime-and-evaluation.md) and may not read the interpolated values. It validates
    syntax of a fragment; it cannot validate a whole statement that spans a hole. A target that
    needs the whole statement checks it in `finish` and declares `effect Build = throws ...`.
17. **Proposed.** The embedded-language service that highlights and completes a fragment is attached
    with the attribute that already exists, `tooling::embedded`, placed on the parameter that
    receives the text:

```nieve
#[tooling::embedded(parameter: text, service: sql_fragments)]
function append_literal(var self, _ text: String) -> Unit {
    self.text = concat(self.text, text);
}
```

The attribute's `ParamRef` checks that `text` is a parameter of this function. The editor
finds the service from the declaration, not from a list in the compiler.

### Interaction with the evaluator

18. **Proposed.** The lowering is ordinary nv code, so the evaluator runs it unchanged when a
    literal appears in a constant, an attribute argument or a literal body. Every called function
    must be evaluable and every value constant. A hole whose value is not a constant is
    `nv::semantic::nonconstant_initializer`, and a non-evaluable overload is
    `nv::semantic::compile_time_helper` ([07](07-comptime-and-evaluation.md)). That is why the
    bundled `Display` overloads and `StringBuilder` are evaluator-aware.
19. **Proposed.** Both mechanisms are visible to documentation. The existing documentation attribute
    takes a `Markdown` value, so `#[meta::doc(Markdown "Returns \(NAME)")]` is valid when `NAME` is
    a constant. `#:md("...")` stays the compact spelling of a plain literal.

## Repo notes

- `typed_text` in `crates/tree-sitter-nieve/grammar.js` is `type_name string`. Its AST node already
  carries both parts, so the checker that resolves `Markdown "**Ready**"` today by looking for a
  literal that returns the prefix type gains one step: if the string has holes, skip literal
  lookup and require `FromInterpolation`.
- `docs/typed_literals.md` §9 lists "composite and interpolated literals" as open. This file closes
  the interpolated half and leaves `ListLiteral` and `MapLiteral` alone.
- The `tooling::embedded` attribute exists on `main` and is documented as "the value is stored; no
  tool runs the service yet". This batch gives it its first consumer ([08](08-tooling.md)).
- The comparison table's collection column points at the control-flow batch's
  `08-collections.md`, whose `FromElements` design is already on `main`.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Prefixed interpolated literals mirror `Set [..]` via `FromInterpolation` | Decided |
| 2 | Lowering is `begin`, `append_literal`, `interpolate`, `finish` | Proposed |
| 3 | The builder type is an associated type; `Build` is an associated effect | Proposed |
| 4 | No type inference of a target from an annotation | Proposed |
| 5 | `literal` callables never take holes; `#:` with `\(` is an error | Proposed |
| 6 | `literal` wins for plain text; `FromInterpolation` covers plain text otherwise | Proposed |
| 7 | `Markdown` is a bundled target that escapes `String` and writes `Markdown` raw | Proposed |
| 8 | Optional `InterpolationSegments` validates fixed text at compile time | Proposed |
| 9 | Embedded language service attached with `tooling::embedded` on `append_literal` | Proposed |
