# 05. `Text` and `Display`

Part of the [strings proposal](00-overview.md). Previous: [04 text types](04-text-types.md). Next:
[06 Display and Debug](06-display-and-debug.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.

**Recommendation.** Do not make `Text` a trait, and remove the `Text` struct. `String` is the text
type, `Display` means "can be shown to a person", `Debug` means "can be shown to a developer", and
nothing else is needed. The reasoning is below; the rejected trait is written out in full so it can
be adopted without further design if the answer changes.

## Examples

### Where each word is used

```nieve
function banner<T>(_ value: T) -> String when T: Display {
    "[\(value)]"                        // needs Display: "can be shown"
}

function shout(_ text: String) -> String {
    text.upper()                        // needs text: it is a String
}

function dump<T>(_ value: T) -> String when T: Debug {
    "value = \(debug(value))"           // needs Debug: "faithful, for a developer"
}
```

- `banner` accepts an `Int`, a `Char`, a `Money`, and a `String`. What they share is not "being
  text"; it is that each can be written for a reader. That is `Display`.
- `shout` asks for text and gets the one type that is text.
- `dump` accepts anything with a `Debug` form, including values with no `Display`.

### What a `Text` trait would add

```nieve
// Rejected: written out so it can be adopted without redesign.
pub trait Text {
    function as_string(self) -> String;
}

pub impl Text for String { function as_string(self) -> String { self } }
pub impl Text for Grapheme { function as_string(self) -> String { self.string() } }
pub impl Text for Markdown { function as_string(self) -> String { self.source } }

function shout<T>(_ text: T) -> String when T: Text {
    text.as_string().upper()
}
```

`shout(Markdown "**hi**")` now compiles and upper-cases the markup. A `Markdown` is text in a
representation sense and not in a meaning sense, and the types exist to keep those apart.

### Where the questions go

| Question | Answer | Where |
| :--- | :--- | :--- |
| What bytes does this hold? | `String`, `Bytes` | the type |
| How is it shown to a person? | `Display` | [06](06-display-and-debug.md) |
| How is it shown to a developer? | `Debug` | [06](06-display-and-debug.md) |
| Where can text be written? | `StringBuilder` or an `InterpolationBuilder` | [03](03-typed-interpolated-literals.md) |
| How do I build one from a value of another type? | an explicit method or interpolation | [04](04-text-types.md) |

## The idea behind these words

A text system answers three different questions, and giving each its own name is what keeps it
simple.

- **Representation.** What does the value hold, and which operations are correct on it? Bytes in
  UTF-8 order, scalar values, clusters. This is a type question. Nieve answers it with distinct
  types: `String`, `Char`, `Grapheme`, `Bytes`.
- **Presentation.** How does this value read to a person? This varies by type and is open-ended:
  a `Money`, a `Duration`, a `Path` each has one natural reading. A trait fits, because the set of
  types is open and each owner decides. That is `Display`.
- **Diagnosis.** What exactly is this value, as a developer would write it? That is `Debug`. It is
  faithful rather than friendly, and it exists for every type, by derivation.

Swift names these `String` (with `Substring` and `StringProtocol` because two storage types need a
shared interface), `CustomStringConvertible` and `CustomDebugStringConvertible`. Rust names them
`str` and `String` (no common trait; one converts), `Display` and `Debug`. The only reason Swift
needs a protocol for "is text" is that it has more than one text storage type. Nieve dropped
`StringView` and `Buffer` ([04](04-text-types.md)). There is no second storage type to unify.

## Rules

1. **Proposed.** The struct `Text { value: String }` is removed. Its doc comment is "a wrapper for
   text values"; it has no impls, no prelude export, no invariant, and no behavior beyond `String`.
   A wrapper that holds a rule, such as non-empty text or NFC-normalized text, is a user struct
   with its own constructor.
2. **Proposed.** There is no `Text` trait. The reasons, in order of weight:
   - *Correctness.* Every candidate implementor is a type that was made distinct on purpose.
     `Markdown` and `Grapheme` are not interchangeable with plain text, and a bound that accepts
     them for a text parameter reintroduces the confusion they exist to prevent.
   - *Overloads.* `interpolate` already ranks by specificity. A `Text` overload next to
     `Display` is ambiguous for `String`, which would need a new ranking rule for no gain.
   - *Performance.* A `String` parameter is monomorphic and direct. A `T: Text` parameter is
     specialized per implementor, or dispatched, on the hottest type in any program.
   - *Cost of being wrong.* Adding the trait later does not break code: `String` would
     implement it, and no existing signature changes. Removing it later would.
3. **Proposed.** The condition that reverses this is a second text storage type with a reason to
   exist, for example a rope or an interned symbol. At that point the sketch above is the trait;
   it is not needed for any feature in this batch.
4. **Proposed.** `Display` means "can be shown to a person". A `Display` implementation never fails,
   never suspends, and does not depend on locale, time zone, or environment, so the same value
   prints the same text on every host. Localization is explicit: a type or a label, never an
   ambient setting. The trait and its derivation story are in [06](06-display-and-debug.md).
5. **Proposed.** `String` implements `Display` by writing itself. The same is true of `Char`,
   `Grapheme` and `Markdown` (its source). `Bytes` does not implement it ([04](04-text-types.md),
   rule 12).
6. **Proposed.** A function that needs to accept "text from anywhere" takes `String` and its caller
   converts explicitly: `"\(value)"` for any `Display` value, `cluster.string()` for a `Grapheme`,
   `markdown.source` for a `Markdown`. There is no conversion from `Bytes` except
   `decode_utf8()`, which can fail.

## Repo notes

- `Text` appears in `crates/nieve_core_lib/nv/src/text.nv` (the struct and the file comment,
  "`String` for quoted literals and `Text` for text values") and in
  `crates/nieve_analysis/src/semantic/construction_tests.rs`. That test,
  `bundled_types_outside_the_prelude_are_imported_or_qualified`, uses `Text` as its example of a
  bundled type outside the prelude: an import, a qualified path, and an `import_conflict` with a
  local `struct Text`. It switches to `Markdown`, which is also outside the prelude, and the
  assertions stay the same.
- `docs/reference/syntax/string.md` and `docs/typed_literals.md` never mention `Text`, so no
  reference text changes beyond the file comment.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Remove the `Text` struct | Proposed |
| 2 | No `Text` trait; `String` is the text type | Proposed |
| 3 | `Display` is "can be shown to a person"; total, pure, locale-free | Proposed |
| 4 | `Debug` is "faithful for a developer" and exists for every type | Proposed |
| 5 | Explicit conversions only; `Bytes` has no `Display` | Proposed |
