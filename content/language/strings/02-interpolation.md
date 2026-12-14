# 02. Interpolation

Part of the [strings proposal](00-overview.md). Previous:
[01 literals and escapes](01-literals-and-escapes.md). Next:
[03 typed interpolated literals](03-typed-interpolated-literals.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.
Today `\(` is the invalid escape `nv::syntax::string_escape`, and the only way to join text is the
binary `concat` operation.

## Examples

### Values inside text

```nieve
function greeting(_ name: String, _ visits: Int) -> String {
    "hello \(name), this is visit \(visits)"
}

function area(_ width: Int, _ height: Int) -> String {
    "\(width) x \(height) = \(multiply(width, height))"
}
```

- `\(` opens an interpolation and the matching `)` closes it. What is inside is ordinary code:
  calls, field reads, nested strings, nested interpolations.
- The first expression is the value. Every expression after a comma is a labeled argument, written
  as a call writes it, `label: expr`.
- The result is a `String`. Nothing converts implicitly: `visits` is an `Int`, and `\(visits)` picks
  the `interpolate` overload for `Int`.

### Labels choose formatting

```nieve
function row(_ index: Int, _ price: Money, _ ratio: Float) -> String {
    "\(index, width: 3, fill: '0') | \(price, currency: .Eur) | \(ratio, places: 2)"
}
```

With `index = 7`, `price = Money(cents: 1999)` and `ratio = 0.5`, the value is
`"007 | EUR 19.99 | 0.50"`. The labels are the parameters of the `interpolate` overload that the
checker picked. `width`, `fill` and `places` are declared by the bundled overloads
([06](06-display-and-debug.md#bundled-labels)). `currency` is declared by whoever owns `Money`:

```nieve
#![scope::import(nv::op, members: [interpolate])]
#![scope::import(nv::text, types: [StringBuilder])]

pub impl interpolate for StringBuilder {
    function interpolate(var self, _ value: Money, currency: Currency = .Usd) -> Unit {
        self.append(currency.code());
        self.append(" ");
        value.display(into: &self);
    }
}
```

This block is a new overload, not a change to `String` or `StringBuilder`. Its shape checks against
`main` today with `interpolate` declared as a plain operation (see [Repo notes](#repo-notes)).

### Lowering

```nieve unchecked
// "hi \(name)!"
{
    var $b = String::begin(literal_length: 4, interpolations: 1);
    $b.append_literal("hi ");
    interpolate(&$b, name);
    $b.append_literal("!");
    String::finish($b)
}
```

- `$b` is a hidden local. Source cannot name it, borrow it, or capture it.
- `interpolate(&$b, name)` is the call `interpolate(&builder, value, label: x)`: the builder is the
  receiver, the value is the first argument, and the written labels follow.
- Empty text parts emit nothing. `"\(a)\(b)"` has no `append_literal` calls at all.
- `String::begin`, `append_literal` and `String::finish` come from the `FromInterpolation` trait
  that [03](03-typed-interpolated-literals.md) describes. An unprefixed literal targets `String`;
  `Sql "...\(x)"` targets `Sql` with the same lowering.

### What is rejected

```nieve
function rejected(_ point: Point, _ items: List<Int>) -> Unit {
    let a = "at \(point)";            // nv::semantic::not_interpolatable: Point has no Display
    let b = "items \(items)";         // nv::semantic::not_interpolatable
    let c = "n \(3, wdth: 4)";        // nv::semantic::argument_label: no label `wdth`, try `width`
    let d = "empty \()";              // nv::syntax::interpolation_empty
    let e = "x \(label: 3)";          // nv::syntax::interpolation_value: the value has no label
    let f = 'c\(1)';                  // nv::syntax::string_escape (chars do not interpolate)
}

function in_pattern(_ s: String) -> Int {
    match s {
        "a \(1)" -> 1,                // nv::syntax::interpolation_in_pattern
        _ -> 0,
    }
}
```

`not_interpolatable` reads: `Point cannot be interpolated into String`, with the fixes "implement
`Display` for `Point`" and "write `\(debug(point))`".

## Rules

### Syntax

1. **Decided.** Swift-style interpolation: `\(expression)` inside a string, with extra labeled
   arguments after the value, `\(value, label: x)`.
2. **Proposed.** The text between `\(` and its matching `)` is an argument list in the grammar of
   call arguments (`docs/reference/syntax/call.md`), except that the first entry must be unlabeled
   and there is exactly one value. A second unlabeled argument is
   `nv::semantic::argument_label`. `\()` is `nv::syntax::interpolation_empty`, and a labeled first
   entry is `nv::syntax::interpolation_value`.
3. **Proposed.** Interpolation is allowed in `"..."` and `"""..."""`, with or without a type prefix.
   It is not allowed in raw strings, chars or byte strings, in patterns, or in an explicit
   `#:name("...")` literal ([03](03-typed-interpolated-literals.md#how-it-meets-literal-callables)).
4. **Proposed.** `\(` cannot appear as plain text. To write a backslash followed by a parenthesis,
   write `"\\("` or use a raw string.
5. **Proposed.** Interpolations nest. `"a \("b \(c)")"` is valid; the inner literal is its own
   lowering. A string inside `\(...)` may contain `)` and `"` freely, and the scanner tracks
   parentheses so those do not end the outer interpolation early.
6. **Proposed.** A multiline string may interpolate. The source inside `\(...)` may itself span
   lines and is not subject to the margin; only the text parts are
   ([01](01-literals-and-escapes.md#multiline-strings)).

### Meaning

7. **Proposed.** Interpolation is a **call**, never a coercion. The checker resolves
   `interpolate` with the builder, the value, and the written labels, exactly like any other
   operation call (`docs/reference/syntax/operations.md`). Overload choice uses the value's type,
   the labels, defaults, and specificity. A tie is `nv::semantic::ambiguous_call` listing the
   candidates and their providers.
8. **Decided.** `interpolate` is an operation, so any package can add overloads. The bundled
   `nv::op::interpolate` is declared with the other core operations in `op.nv` and carries
   `#[compiler::lang("interpolate")]`.
9. **Proposed.** The receiver is the builder, as in `interpolate(&builder, value, label:)`. The
   builder's owner decides what a target accepts and how a value is written into it, which is what
   makes escaping and parameter binding safe in [03](03-typed-interpolated-literals.md#examples).
   The alternative, with the value as receiver, would let any value type write itself into any
   builder, including an HTML builder, with no escaping step. It is rejected for that reason.
10. **Proposed.** The bundled `StringBuilder` has one generic overload,
    `interpolate<T>(var self, _ value: T) when T: Display`, plus the labeled overloads in
    [06](06-display-and-debug.md#bundled-labels). A type with no overload is
    `not_interpolatable`. Because `Display` is a trait, `Point` becomes interpolable by
    implementing it; no special case lists the types that work.
11. **Proposed.** A package may declare overloads for a builder it does not own. The existing
    provider rule makes that overload visible only where `scope::operations` activates it. That is
    awkward for the common case, a type's owner adding a labeled overload for its own type, so this
    batch widens the rule: **a public overload is supplied automatically by the package that owns
    the receiver type or the type of any non-generic parameter in the overload.** Two packages
    supplying the same signature is still `ambiguous_call`. `docs/reference/syntax/operations.md`
    and the `operation_activation` diagnostic change accordingly.
12. **Proposed.** The expression's type is the target's `Self`. For an unprefixed literal that is
    the result type of the `default_text_literal` callable, `String`. Annotations never pick it:
    `let q: Sql = "...\(x)"` is `binding_type` with the fix "write `Sql "..."`".

### Evaluation

13. **Proposed.** Order is left to right. The arguments of one interpolation are evaluated, then its
    `interpolate` call runs, then the next text part is appended. Each text part is appended
    before the next argument is evaluated.
14. **Proposed.** Effects compose by union: those of every argument expression, those of every
    chosen `interpolate` overload, and the target's `Build` effect. A plain `String` interpolation
    of `Display` values has none, so it is allowed in constants and default arguments. A `suspend`
    or `throws` inside `\(...)` makes the enclosing function suspend or throw, as it would outside
    the string.
15. **Proposed.** `return`, `break`, `continue` and `give` may appear in `\(...)` as expressions of
    type `Never`. They discard the half-built value. Nothing observes the hidden builder.
16. **Proposed.** Interpolation in a `const`, an attribute argument, or a literal body is evaluated
    at compile time and needs every called overload to be evaluable
    ([07](07-comptime-and-evaluation.md)).

### Performance

17. **Proposed.** One literal is one builder. `begin` receives the total length of the decoded text
    parts and the number of interpolations so a builder can reserve once. For `String` the reserve
    is `literal_length + 8 * interpolations` bytes. The hint is advisory.
18. **Proposed.** Writing a value does not allocate an intermediate `String`. The bundled `Display`
    contract writes into the builder ([06](06-display-and-debug.md)), integers format their digits
    in place, and a `String` value is copied into the builder once.
19. **Proposed.** `finish` for `String` hands over the builder's buffer without copying, so the
    whole literal is linear in its output size.
20. **Proposed.** As-if folding is allowed. A literal with no interpolation is the same `String` as
    today. `"\(s)"` with `s: String` and no text equals `s`. A literal whose parts are all constants
    may be folded at compile time. Folding never changes a result, so it is not observable.
21. **Proposed.** Lint `nv::lint::redundant_interpolation` (warn) flags `"\(s)"` for a `String`
    value and offers the fix `s`. Lint `nv::lint::concat_chain` (warn) flags three or more operands
    joined by nested `concat` on `String` and offers to rewrite them as one interpolated literal.
    `concat` itself stays a bundled operation.

### Checking

22. **Proposed.** Lowering is part of inference of the enclosing body, in the same query as the rest
    of its expressions (`infer_body`). It adds no package-wide index, and an edit to an
    `interpolate` overload invalidates only the bodies that resolved through it. Overload
    resolution is memoized per body for each (builder type, value type, label set).
23. **Proposed.** New codes: `nv::syntax::interpolation_empty`, `nv::syntax::interpolation_value`,
    `nv::syntax::interpolation_in_pattern`, `nv::semantic::not_interpolatable` and
    `nv::semantic::interpolation_target` (see [03](03-typed-interpolated-literals.md)).

## Repo notes

- `docs/reference/syntax/operations.md` already says another package can contribute an overload with
  the same `impl` form and that `scope::operations` activates a provider for a file. Rule 11 changes
  only who is supplied automatically.
- The prototype in `snippets/builder_target.nv` (in this folder) declares `interpolate`, a builder
  trait with `type Builder: InterpolationBuilder`, and a `Sql` target using `var self` overloads. It
  passes `nieve check` at `017ce1d` when the lowering is written out by hand. A static call such as
  `Sql::begin(...)` does not resolve today ("unknown function"), which is why lowering calls the
  trait functions through the lang item, as `from_elements` is called, and not through a path.
- Struct fields written through `var self` must be declared `var` (`var text: String`), as the
  prototype shows. `StringBuilder` is an opaque type in [04](04-text-types.md#stringbuilder), so
  it does not need that.
- The `\(` rejection is already in place: `nieve check` on `"hi \(name)"` reports
  `nv::syntax::string_escape` at the two characters `\(`.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Swift-style `\(expr, label: x)` | Decided |
| 2 | `interpolate` is an operation; packages add overloads | Decided |
| 3 | Interpolation is a call, not a coercion | Proposed |
| 4 | Builder is the receiver: `interpolate(&builder, value, label:)` | Proposed |
| 5 | Widen automatic provider supply to owners of any non-generic parameter type | Proposed |
| 6 | Left-to-right evaluation; effects compose by union; jumps allowed | Proposed |
| 7 | One builder per literal; capacity hint; no intermediate strings | Proposed |
| 8 | As-if folding; lints `redundant_interpolation` and `concat_chain` | Proposed |
| 9 | No interpolation in raw, char, byte, pattern, or `#:` forms | Proposed |
| 10 | Result type is the target's `Self`; annotations never choose it | Proposed |
