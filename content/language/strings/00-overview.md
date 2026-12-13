# Strings in Nieve: overview

A proposal for how Nieve writes, builds, formats and types text: literal forms, interpolation,
typed interpolated literals, the text types, `Display` and `Debug`, and how all of it meets the
compile-time evaluator and the editor. It is a design, not an implementation, and it does not
change the language yet. Every topic below ships in this batch.

Written against `main` at `017ce1d`, after the magic-removal stack (PRs 139 to 149) merged.
Sources: `crates/nieve_core_lib/nv/src/text.nv` and `lang/literals.nv`,
`docs/reference/syntax/string.md`, `docs/typed_literals.md`, `docs/comptime.md`,
`docs/reference/syntax/operations.md`, `collection.md` and `traits.md`,
`crates/tree-sitter-nieve/grammar.js`, `crates/nieve_analysis/src/semantic/literals.rs`,
`crates/nieve_analysis/src/eval/`, and `examples/semantics/`. The control-flow batch in
`../control-flow/` is the style and the base for `for`, `match`, `var` and traits.

## What is on `main` today

Everything below was read from the tree at `017ce1d` and, where marked, run with `nieve check`
(`snippets/current_state.nv` passes).

| Area | State on `main` |
| :--- | :--- |
| `String` | A primitive in `text.nv` (`#[compiler::primitive("string")]`). Impls only for `equals`, `concat`, `hash`, `less_than` and `Ordered`, all intrinsics. No methods. |
| Literal `"..."` | One token, single line (`grammar.js` `string`). A declared `literal String` (lang `default_text_literal`) calls `decode_text`. |
| Escapes | Strict: `\"` `\\` `\n` `\r` `\t` `\0` `\u{1..6 hex}`. Anything else, a surrogate, or an out-of-range scalar is `nv::syntax::string_escape` (`semantic/literals.rs` `decode_string`). `\(` is one of the errors. |
| Type-prefixed text | `Markdown "**Ready**"`, `String "ready"`, `Tagged<Int> "x"`: the checker picks a visible `literal` by its result type (`valid/text_interpreters.nv`). |
| Explicit literals | `#:md("...")`, `#:name(...)`; `nv::lang::literals` has `TextLiteral`, `IntegerLiteral`, `NumberLiteral`, `decode_text`, `integer_fits`, `LiteralError`. |
| `Markdown` | `pub struct Markdown { source: String }`, declared literal `md` (lang `documentation_literal`). No methods. |
| `StringBuilder` | `pub struct StringBuilder { parts: Vec<String> }`. No methods; built by hand as `StringBuilder(parts: [...])`. |
| `Text` | `pub struct Text { value: String }`. No impls, not in the prelude, one use in a test. |
| `Byte` | `pub type Byte = UInt8;` and `#:Byte(0xff)`. |
| Evaluator | Budget 10,000 steps, depth 128, 1 MiB strings. Strings: `concat`, `equals`, `less_than`, `decode_text`. `#[meta::comptime]` helpers take immutable parameters. |
| Operations | `equals`, `concat`, `get` and the arithmetic verbs in `nv::op`. Overloads by receiver type and label; other packages add overloads with `impl op for Type`. |
| Collections | The literal model this batch mirrors: `Set [a, b]` is `FromElements` (lang `from_elements`), bare `[a, b]` is `Vec` (`default_elements`). |
| `tooling::embedded` | Declared attribute for an embedded-language service; "no tool runs the service yet". |
| Hashing | `Hashable` is `hash(self) -> UInt`. |

**Not on `main`.** Interpolation (`\(` is an error). Multiline, raw and byte strings and char
literals (`r"x"` and `b"x"` parse as text of the unknown types `r` and `b`; `'a'` and `"""` are
syntax errors). `Char`, `Grapheme`, `Bytes`. `Display` and `Debug`; nothing converts an `Int` to
text, and `concat` is the only way to join strings. Any method on a text type. A `FromInterpolation`
trait. Evaluator support for `var` parameters or builders.

**What the recent work settled.** Declared attributes, typed references, the evaluator,
`literal` callables, type-prefixed text, `Markdown` and the strict escape list all landed with the
magic-removal stack. Strings build on that machinery rather than adding to it: a string literal
form is syntax, and every behavior beyond syntax is an nv declaration.

## Topics

- [01 literals and escapes](01-literals-and-escapes.md): every literal form, escape lists,
  multiline margins, raw, byte and char literals, source hygiene, no implicit coercion.
- [02 interpolation](02-interpolation.md): `\(value, label: x)`, the `interpolate` operation,
  lowering, evaluation order, effects, performance, lints.
- [03 typed interpolated literals](03-typed-interpolated-literals.md): `Sql "..."`,
  `Html """..."""`, `FromInterpolation`, how it meets `literal` callables, segment validation.
- [04 text types](04-text-types.md): `String`, `Char`, `Grapheme`, `Bytes`, `Byte`, `Markdown`,
  `StringBuilder` and their APIs.
- [05 Text and Display](05-text-and-display.md): whether `Text` is a trait; the recommendation and
  the reasoning.
- [06 Display and Debug](06-display-and-debug.md): both traits, derivation, labels, number
  formatting.
- [07 compile time and the evaluator](07-comptime-and-evaluation.md): interpolation in constants
  and attributes, evaluator additions, limits, benchmarks.
- [08 tooling](08-tooling.md): highlighting, completion, hover, diagnostics, code actions,
  embedded languages.
- [09 end-to-end](09-end-to-end.md): one script that uses all of the above.

Each file leads with snippets, then rules, repo notes, and a decisions log.

## How the topics depend on each other

```mermaid
graph TD
  T01[01 literals and escapes]
  T02[02 interpolation]
  T03[03 typed interpolated literals]
  T04[04 text types]
  T05[05 Text and Display]
  T06[06 Display and Debug]
  T07[07 compile time and the evaluator]
  T08[08 tooling]
  T09[09 end-to-end]
  T01 --> T02
  T04 --> T01
  T06 --> T02
  T02 --> T03
  T04 --> T05
  T05 --> T06
  T03 --> T07
  T06 --> T07
  T03 --> T08
  T07 --> T09
  T08 --> T09
```

- Chars and bytes (04) are the types of the literals in 01. Interpolation (02) calls `interpolate`,
  which formats through `Display` (06), whose sink is the `StringBuilder` of 04.
- Typed interpolated literals (03) are the same lowering with a different target. The evaluator
  (07) runs that lowering unchanged, and tooling (08) reads it from declarations.

## Shared conventions

- **Status words.** **Current** is on `main`. **Decided** is confirmed for this batch. **Proposed**
  is a pick made here inside a decided direction. Nothing is postponed.
- **Decided before this batch.** Swift-style interpolation, `Markdown` as a real type with an `md`
  alias, `StringBuilder` as a real type, `StringView` and `Buffer` dropped, `<>` generics, strict
  escapes, and typed literals chosen by prefix, never by annotation.
- **New keywords.** None. Prefixes `r`, `b`, `br` are recognized only when glued to a quote.
- **No implicit coercion.** Between any two text types, and from any value to text. A value reaches
  text through `interpolate` or an explicit method.
- **Everything beyond syntax is a declaration.** Traits, operations, literals, attributes, and
  lang roles in nv. The checker knows the new lexical forms, the lowering shape, and nothing about
  `Sql`, `Html`, `width` or `currency`.
- **Equality** is the `equals` operation; Nieve has no `==`. **Generics** are `<>`. **Arithmetic**
  uses `add`, `subtract`, `multiply`, `divide` and `less_than`. There is no `it`, no `${}`
  interpolation, and no `MutableList` or `Array`.
- **Diagnostics** use `nv::syntax::*`, `nv::semantic::*` and `nv::eval::*`. New codes are declared
  in `crates/nieve_core_lib/nv/src/lang/diagnostics/` with `#[diagnostic::level]`.
- **No personal names** appear in any file, snippet, or example.
- **Goals.** Correctness first: no silent conversion, no hidden normalization, identical results
  on every host. Performance second: one buffer per literal, no intermediate strings, linear
  decoders, and no package-wide index.

## PR stack

One stack, managed with `gh stack`, all PRs drafts, in a clean worktree of `main`, not the current
checkout. Each PR keeps the per-item query shape (`item_ast`, `function_body`, `infer_body`,
`function_effects`, `file_diagnostics`) and adds no package-wide index. Each PR runs the crate
tests, `mise run nvim:test`, the site highlighter build where grammar changes, and `rumdl check` on
changed Markdown (MD013 at 100).

1. **`str/01-lexical-forms`**: external scanner for strings; multiline, raw, byte and char literals;
   `CharLiteral` and `BytesLiteral`; one shared decoder in `semantic/literals.rs` with per-kind
   escape sets; CRLF normalization; control and bidi checks; new `nv::syntax::*` codes; highlight
   queries and `site/src/lib/nieve-highlight.ts`. Benchmark: the 8,000-function input stays within 3
   percent.
2. **`str/02-text-types`**: `Char`, `Grapheme`, `Bytes`; `StringBuilder` as an opaque buffer;
   `StringIndex` and the `String` methods; `NormalForm`; the declared `Char`, `Bytes` and `Grapheme`
   literals; `hex` and `base64`; removal of `Text`; prelude exports. Updates the `Text` and
   `StringBuilder` uses in tests and `examples/`.
3. **`str/03-display-debug`**: `Display`, `Debug`, `DebugWriter`, `Debugged`, `debug`, `quoted`;
   bundled impls and the Float and integer formatting rules; the `Debug` derive template;
   `#[debug::redact]`.
4. **`str/04-interpolation`**: `\(` in the grammar and lowering in `infer_body`;
   `nv::op::interpolate`; `InterpolationBuilder` and `FromInterpolation` with `String` as the
   default target; the bundled labeled overloads; the provider-supply rule change;
   `redundant_interpolation` and `concat_chain`; the new semantic codes.
5. **`str/05-typed-interpolation`**: prefixed interpolated literals, precedence with `literal`,
   `interpolation_target`, `InterpolationSegments` and the escape map, the `Markdown` target.
6. **`str/06-evaluator`**: `var` write-back, builder, formatting and Unicode intrinsics;
   interpolation in constants, attributes and literal bodies; folding; the strings benchmark input.
7. **`str/07-tooling`**: hole completion, hover and navigation, selection and folding, the code
   actions, `tooling::embedded` consumption in the language server, the Neovim queries.
8. **`str/08-docs-and-guides`**: `docs/reference/syntax/string.md` (rewritten), a new `text.md`,
   updates to `traits.md` (Display and Debug derive), `operations.md` (provider rule),
   `lang_items.md` (new roles), `numeric.md`, `collection.md` (cross-link), `meta.json`,
   `docs/typed_literals.md` §4 and §9, `docs/comptime.md`, `docs/reference/lsp/` pages, and a site
   guide for text.

Acceptance: every snippet checks, except the ones written to show a diagnostic, which report the
code shown. The script in [09](09-end-to-end.md) checks against its host packages.

## Conflicts with the repo docs

- `docs/reference/syntax/string.md` describes `"..."` only and says `StringBuilder` "holds a
  `Vec<String>` of parts". Both change.
- `docs/typed_literals.md` lists "composite and interpolated literals" as open (§9) and treats
  `TextLiteral` source mapping as a goal (§4). Files 01 and 03 settle them for text.
- `docs/comptime.md` says comptime helper parameters must be immutable.
  [07](07-comptime-and-evaluation.md) relaxes this for `var`.
- `docs/reference/syntax/operations.md` says the receiver type's package supplies overloads
  automatically. [02](02-interpolation.md#meaning) widens that to any non-generic parameter type.
- `examples/semantics/valid/text_interpreters.nv` builds `StringBuilder(parts: [...])` and uses
  `Markdown` qualified. The first changes with `StringBuilder`.
- The earlier external proposal used `[]` generics, `List`, `MutableList` and `Array` as spelled
  there, an `it` lambda parameter, its own `return` rules, `==`, arithmetic operator symbols, and
  `${}` interpolation. None of those is used here. This batch follows `main`: `<>` generics,
  `List<T>` and `Vec<T>`, `$0` and explicit lambda parameters, `equals`, `add` and friends, and
  `\(...)`.
- `Hashable` on `main` is `hash(self) -> UInt`. An earlier design discussion proposed
  `hash(self, into var hasher: Hasher)`; that form has not landed, and this batch follows `main`.

## Snippets

`snippets/` holds the three files that were run through `nieve check` at `017ce1d` to ground the
design:

- `current_state.nv`: the shipped forms (plain and type-prefixed text, `#:md`, a custom `literal`,
  `StringBuilder`). Passes.
- `builder_target.nv`: the `interpolate` operation, `InterpolationBuilder`, `FromInterpolation` and
  a `Sql` target, with the lowering written by hand. Passes.
- `display_debug.nv`: `Display`, `Debug`, `DebugWriter`, `Debugged`, `debug`, a labeled
  `interpolate` overload and a generic overload. Passes with `fill: String` standing in for the
  proposed `Char`.

## Decisions log

Each file ends with a full log. Counts and the main Proposed picks:

- [01](01-literals-and-escapes.md#decisions-log): 3 decided, 10 proposed. Glued prefixes `r` `b`
  `br`; counted-hash raw strings; strict multiline margin and CRLF normalization; control and bidi
  rejection; one decoder.
- [02](02-interpolation.md#decisions-log): 2 decided, 8 proposed. Builder is the receiver; wider
  provider supply; left-to-right evaluation; lints.
- [03](03-typed-interpolated-literals.md#decisions-log): 1 decided, 8 proposed.
  `FromInterpolation` with an associated builder and `Build` effect; `literal` never takes holes;
  optional segment validation; `tooling::embedded` on `append_literal`.
- [04](04-text-types.md#decisions-log): 3 decided, 10 proposed. `String` not iterable; no integer
  indexing; opaque `StringBuilder`; `Grapheme` invariant; `Markdown` without `concat`.
- [05](05-text-and-display.md#decisions-log): 5 proposed. Remove `Text`; no `Text` trait.
- [06](06-display-and-debug.md#decisions-log): 10 proposed. `Display` writes into `StringBuilder`;
  `Debug` derives; ECMAScript float thresholds; wrapper functions, not labels.
- [07](07-comptime-and-evaluation.md#decisions-log): 8 proposed. Write-back `var`; constants'
  holes; benchmark gates.
- [08](08-tooling.md#decisions-log): 6 proposed. Everything from declarations; embedded services
  never run by `nieve check`.

## Open decisions to confirm

These are the picks most worth a second look, each with the recommendation the files already
take:

1. **Builder or value as the receiver of `interpolate`.** Recommended: the builder, as in
   `interpolate(&builder, value, label:)`, so a target controls escaping
   ([02](02-interpolation.md)).
2. **Widen automatic provider supply** to owners of any non-generic parameter type. Recommended:
   yes, otherwise a type's owner needs `scope::operations` in every file to add a label.
3. **`Text`.** Recommended: remove the struct, add no trait ([05](05-text-and-display.md)).
4. **`StringBuilder` shape.** Recommended: an opaque contiguous buffer, not the struct of parts
   ([04](04-text-types.md)).
5. **`String` not iterable.** Recommended: yes, with `chars()`, `graphemes()`, `bytes()`.
6. **Strict source hygiene.** Recommended: reject raw control and bidirectional characters inside
   literals ([01](01-literals-and-escapes.md)).
7. **Display sink.** Recommended: `Display` writes into `StringBuilder`, not a generic sink, and
   escaping targets use a scratch buffer ([06](06-display-and-debug.md)).
8. **Float text and `Debug` forms.** Recommended: ECMAScript thresholds; `Debug` output is a valid
   expression; `debug(value)` and `quoted(text)` are wrapper functions.
9. **Prelude growth.** Recommended: `Char`, `Grapheme`, `Bytes`, `Display`, `Debug`, `debug`.
10. **Evaluator `var` write-back.** Recommended: yes, so interpolation needs no second
    implementation at compile time ([07](07-comptime-and-evaluation.md)).
