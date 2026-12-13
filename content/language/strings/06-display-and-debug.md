# 06. `Display` and `Debug`

Part of the [strings proposal](00-overview.md). Previous:
[05 Text and Display](05-text-and-display.md). Next:
[07 compile-time and evaluation](07-comptime-and-evaluation.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.
Neither trait exists on `main`. Interpolation needs them: `\(value)` is the way every value reaches
a string.

## Examples

### Implement `Display`

```nieve
#![scope::import(nv::op, members: [interpolate])]

pub struct Money {
    major: Int,
    minor: Int,
    currency: Currency,
}

pub impl Display for Money {
    function display(self, into var out: StringBuilder) -> Unit {
        out.append(self.currency.code());
        out.append(" ");
        interpolate(&out, self.major);
        out.append(".");
        interpolate(&out, self.minor, width: 2, fill: '0');
    }
}

function label(_ price: Money) -> String {
    "total: \(price)"                    // total: EUR 19.99
}
```

- `display` writes into the builder it is given. It never builds a `String` of its own, so a
  `Display` value inside an interpolated literal costs no extra allocation.
- The body calls `interpolate` directly for the pieces, which is also how a `Display` type picks up
  the numeric labels (`width: 2, fill: '0'`).

### Derive `Debug`

```nieve
pub struct Point {
    x: Int,
    y: Int,
}

pub enum Event {
    Started,
    Tagged(String),
    Moved { x: Int, y: Int },
}

pub impl Debug for Point {}
pub impl Debug for Event {}

function show() -> String {
    "\(debug(Point(x: 1, y: 2))) \(debug(Event::Moved(x: 3, y: 4))) \(debug(Event::Tagged("a\nb")))"
}
```

The value of `show()` is:

```text
Point(x: 1, y: 2) Event::Moved(x: 3, y: 4) Event::Tagged("a\nb")
```

- An empty `impl Debug for Point {}` asks the bundled derive template to supply the method, as
  `impl Equatable for GridKey {}` does today (`docs/reference/syntax/traits.md`).
- `debug(value)` is a function that wraps the value. The wrapper is `Display`, so it goes through
  `\(...)` with no new syntax.
- `debug(value, pretty: true)` writes one field per line:

```text
Point(
    x: 1,
    y: 2,
)
```

### What Debug prints

| Value | Debug form |
| :--- | :--- |
| `42`, `-7` | `42`, `-7` |
| `1.0`, `0.1`, `1e21` | `1.0`, `0.1`, `1e21` |
| `true` | `true` |
| `"a\nb"` | `"a\nb"` (escaped as a literal) |
| `'a'` | `'a'` |
| `Markdown "**x**"` | `Markdown "**x**"` |
| `b"\x7fELF"` | `b"\x7fELF"` |
| `()` | `()` |
| `Option::Some(5)` | `Option::Some(5)` |
| `[1, 2, 3]` (a `Vec`) | `[1, 2, 3]` |
| `["a": 1]` (an `IndexMap`) | `["a": 1]` |
| `Set [1, 2]` (an `IndexSet`) | `IndexSet [1, 2]` |

Output is a valid Nieve expression whenever the type has a literal or constructor form, and it
names the type when the bare syntax would be ambiguous (a `Set` or a variant).

### Hide a field

```nieve
pub struct Login {
    user: String,
    #[debug::redact]
    token: String,
}

pub impl Debug for Login {}

function note(_ login: Login) -> String {
    "\(debug(login))"            // Login(user: "ana", token: <redacted>)
}
```

### Errors

```nieve
function bad(_ point: Point) -> String {
    "\(point)"
    // nv::semantic::not_interpolatable: Point cannot be interpolated into String
    // help: implement Display for Point, or write \(debug(point))
}

function bound<T>(_ value: T) -> String when T: Display {
    "\(value)"
}

function call() -> String {
    bound(Point(x: 1, y: 2))     // nv::semantic::trait_bound: Point does not implement Display
}
```

## The traits

```nieve
#[compiler::lang("display")]
pub trait Display {
    function display(self, into var out: StringBuilder) -> Unit;
}

#[compiler::lang("debug")]
pub trait Debug {
    function debug(self, into var out: DebugWriter) -> Unit;
}

pub struct Debugged<T> {
    value: T,
    pretty: Bool,
}

pub function debug<T>(_ value: T, pretty: Bool = false) -> Debugged<T> when T: Debug {
    Debugged(value: value, pretty: pretty)
}

pub impl<T> Display for Debugged<T> when T: Debug {
    function display(self, into var out: StringBuilder) -> Unit {
        var writer = DebugWriter(out: out, pretty: self.pretty, depth: 0);
        self.value.debug(into: &writer);
    }
}
```

These declarations, with `StringBuilder` and `Char` replaced by stand-ins, and the interpolation
call written by hand, check at `017ce1d` (`snippets/display_debug.nv`). `lang` roles are the same
mechanism as every other bundled hook (`docs/reference/syntax/lang_items.md`).

## Rules

### Display

1. **Proposed.** `Display` is one required method that writes into a `StringBuilder`. The method has
   no `effects` clause, so it neither throws nor suspends. A conformance is therefore
   total and usable in constants and default arguments.
2. **Proposed.** The output is deterministic: the same value yields the same text on every host,
   with no locale, time zone, or environment input.
3. **Proposed.** `Display` is not derived. A derived form would have to choose a layout, and any
   choice would be wrong for most types. A type that wants one writes the impl, usually in a few
   lines of `append` and `interpolate` calls.
4. **Proposed.** Bundled `Display` impls: `Bool` (`true`, `false`), all integer types (decimal, `-`
   for negatives), `Float32` and `Float64`, `Char`, `Grapheme`, `String`, `Markdown` (its source),
   and `Debugged<T>`. There is none for `()`, `Option`, `Result`, collections, `Bytes`, structs,
   enums, or function values.
5. **Proposed.** Float text is the shortest decimal that parses back to the same value. It uses
   plain decimal notation for magnitudes from `1e-6` up to but not including `1e21` and exponent
   form outside that range (`1e21`, `1.5e-8`), the thresholds of ECMAScript's number-to-string.
   Whole values print with no fraction (`1`), negative zero prints `-0`, and the others print `NaN`,
   `inf` and `-inf`. `Debug` differs only by keeping `.0` on whole plain-notation values (`1.0`,
   `-0.0`).

### Debug

6. **Proposed.** `Debug` exists for every bundled type. The bundled impls cover everything in rule
   4, plus `()`, `Option`, `Result`, `Report` (its error), `Bytes`, the collection types, and
   `Entry`. Function values have none.
7. **Proposed.** User types derive it with an empty impl. The template is a
   `#[derive::template]` impl in the bundled package that loops over `reflect::fields<Self>()` and
   `reflect::variants<Self>()` the same way the bundled `Equatable` and `Hashable` templates do. A
   field whose type has no `Debug` is named in the diagnostic at the impl
   (`nv::semantic::derive_field`).
8. **Proposed.** `DebugWriter` is a struct wrapping the `StringBuilder`, the `pretty` flag and the
   current depth. It provides `begin(_ name: String)`, `field<T>(_ name: String, _ value: T)` and
   `item<T>(_ value: T)` for sequences, and `end()`. All layout, comma and indent rules live there,
   so a hand-written `Debug` cannot drift from derived output.
9. **Proposed.** Debug output of a string, char, byte string, or `Markdown` is its literal with the
   strict escape list of [01](01-literals-and-escapes.md), so control characters and bidirectional
   marks appear as `\u{...}` and nothing in a log can disguise itself.
10. **Proposed.** The hash-based collections (`HashMap`, `HashSet`) print in storage order, which is
    unspecified. A test that compares `Debug` text should use `IndexMap`, `IndexSet` or a tree
    collection. Values are acyclic by value semantics, so there is no cycle case.
11. **Proposed.** `#[debug::redact]` is an ordinary attribute declared in `nv::lang::debug` with
    `#[meta::targets([.Field])]`. The template reads it with
    `reflect::attributes<debug::redact>(of: field)` and writes `<redacted>` for that field. This is
    the same pattern a user package would use for its own derive; nothing about it is built in.

### Bundled labels

The bundled package declares `interpolate` overloads that give each family its labels.

| Receiver value | Label | Type | Default | Meaning |
| :--- | :--- | :--- | :--- | :--- |
| integer types | `radix` | `Radix` | `.Decimal` | `.Binary`, `.Octal`, `.Decimal`, `.Hex`, `.HexUpper` |
| integer types | `prefix` | `Bool` | `false` | write `0b`, `0o`, `0x` |
| integer types | `sign` | `Bool` | `false` | write `+` on positive values |
| `Float32`, `Float64` | `places` | `Int` | none | exactly that many fraction digits, rounded half to even |
| numbers, `String`, `Char`, `Grapheme` | `width` | `Int` | `0` | minimum width in graphemes |
| numbers, `String`, `Char`, `Grapheme` | `fill` | `Char` | `' '` | padding |
| numbers, `String`, `Char`, `Grapheme` | `align` | `Align` | right for numbers, left for text | `.Left`, `.Right`, `.Center` |

12. **Proposed.** The table above is the whole bundled vocabulary. `places` has no default, so it
    selects a separate overload. `\(x, places: 2)` picks the fixed-places overload and
    `\(x, width: 4)` picks the default one. `width` counts grapheme clusters, not display columns,
    so East Asian wide characters are not special. A value longer than `width` is never truncated.
    Any other label on these types is `argument_label` with a did-you-mean fix.
13. **Proposed.** Quoting is a function, not a label: `quoted(text)` returns a `Display` wrapper
    that writes the string as a literal, the same text `Debug` gives for a `String`. Wrappers like
    `debug` and `quoted` are the extension point; a package adds its own the same way and no new
    label is needed.
14. **Proposed.** Every bundled overload is `#[meta::comptime]`
    ([07](07-comptime-and-evaluation.md)). Integer and float formatting are intrinsics of the
    evaluator, so a constant such as `"\(PORT, width: 5)"` folds.

### Targets that escape

15. **Proposed.** `Display` writes to a `StringBuilder`, not to the target's builder. A target that
    escapes, such as `Html` in [03](03-typed-interpolated-literals.md), formats a `Display` value
    into a temporary `StringBuilder` and then escapes it into its own buffer. A scratch builder is
    reused across the holes of one literal. The cost is one reused buffer, and the benefit is that
    `Display` stays one trait with no generic sink parameter.

## Repo notes

- The method names are free on `main`: no `display`, `debug`, `Debug`, or `Display` declaration
  exists in `crates/nieve_core_lib`, in `docs/`, or in `examples/`.
- `docs/reference/syntax/traits.md` documents the empty-impl derive for `Equatable` and `Hashable`.
  This file extends the same page.
- The bundled `Equatable` and `Hashable` templates in `op.nv` are the shape `Debug`'s template
  follows, including loops over `reflect::variants` with the variant's own fields.
- The current `Hashable` declaration is `hash(self) -> UInt` (`op.nv`), not a form with a
  hasher parameter. Nothing here depends on the difference.
- `Report<E>` has `attach(_ value: String)` and no formatting of its own. A `Debug` impl for
  `Report` prints the error and its attachments.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `Display` and `Debug` are traits; interpolation formats through them | Proposed |
| 2 | `Display` writes into a `StringBuilder`; total, pure, deterministic | Proposed |
| 3 | `Display` is never derived | Proposed |
| 4 | `Debug` derives with an empty impl; output is a valid expression | Proposed |
| 5 | `debug(value, pretty:)` is a wrapper that is `Display`; no new syntax | Proposed |
| 6 | Float text uses ECMAScript thresholds; `Debug` keeps `.0` | Proposed |
| 7 | `#[debug::redact]` is a declared attribute read by the template | Proposed |
| 8 | Numeric and text labels: `radix`, `prefix`, `sign`, `places`, `width`, `fill`, `align` | Proposed |
| 9 | `quoted` and `debug` are wrapper functions, not labels | Proposed |
| 10 | Escaping targets format through a reused scratch `StringBuilder` | Proposed |
