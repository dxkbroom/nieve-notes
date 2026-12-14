# 08. Tooling

Part of the [strings proposal](00-overview.md). Previous:
[07 compile time and the evaluator](07-comptime-and-evaluation.md). Next:
[09 end-to-end](09-end-to-end.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.

The goal is the same as for attributes and imports: completion, hover and diagnostics come from the
declarations, not from compiler special cases. A package that declares a target type, an
`interpolate` overload, or a `Display` impl gets editor support with no registration.

## Examples

### Completion inside a hole

```nieve unchecked
function row(_ index: Int, _ price: Money) -> String {
    "\(index, |) | \(price, |)"
}
```

At the first `|` the editor offers `width`, `fill`, `align`, `radix`, `prefix`, `sign`. Those are
the labels of the `interpolate` overloads whose receiver is `StringBuilder` and whose value
parameter accepts `Int`. At the second, with `Money`, it offers `currency` and the string labels,
each documented by its parameter's `#[meta::doc]`. After `fill:` it offers values of type `Char`.

Typing `\(` in a string offers the names in scope. A capitalized prefix in expression position lists
the types that implement `FromInterpolation` beside the other constructors, so `Sq` completes to
`Sql` and leaves the cursor ready for a quote.

### Hover

| Cursor on | Hover shows |
| :--- | :--- |
| `\(` | the chosen `interpolate` overload and the target type, for example `Html` |
| a type prefix such as `Sql` in `Sql "..."` | the `FromInterpolation` impl and its `Build` effect |
| a label inside a hole | the declaration of the matching parameter |
| an escape such as `\u{2744}` | the scalar value and its name or `U+2744` |
| a multiline closing delimiter | the margin that was removed, as a width |

### Diagnostics point at the exact text

```nieve
const A = "tab\qhere";             // underlines \q only
const B = """
    one
  two                             // string_indent: underlines the two leading spaces
    """;
const C = Sql "select \(1, wdth: 4)";   // underlines wdth, offers width
```

A thrown `SegmentError` underlines the exact range in the source, even across escapes and removed
margins ([03](03-typed-interpolated-literals.md#segment-validation)).

### Code actions

| Where | Action |
| :--- | :--- |
| `not_interpolatable` | add `impl Display for T { ... }`, or wrap in `debug(...)` |
| `binding_type` with a literal on the right | write the prefix (`Markdown "x"`), `'x'`, or `b"x"` |
| a `concat` chain of three or more | rewrite as one interpolated literal |
| a string with many `\\` | convert to a raw string, and back |
| a string with `\n` escapes | convert to a multiline string, and back |
| `redundant_interpolation` | replace `"\(s)"` with `s` |
| `string_control_character`, `string_bidi_control` | rewrite as `\u{...}` |

## Rules

### Highlighting and parsing

1. **Proposed.** The tree-sitter grammar's string nodes are `string`, `string_content`,
   `escape_sequence`, `interpolation` (with the argument list as its child), `raw_string`,
   `char`, `byte_string` and `byte`. The Neovim queries in `editors/nvim/queries/nieve` and the site
   highlighter in `site/src/lib/nieve-highlight.ts` both map them: `@string` for content,
   `@string.escape` for escapes, `@punctuation.special` for the `\(` and `)` of a hole, and the
   hole's contents highlight as ordinary code.
2. **Proposed.** The corpus in `crates/tree-sitter-nieve/test/corpus` gains cases for each form in
   [01](01-literals-and-escapes.md): nesting depth, a `)` inside a string inside a hole, raw strings
   with hashes, multiline strings with interpolation, unterminated literals of each kind, and an
   incremental edit that opens and closes a hole.
3. **Proposed.** The language server's semantic tokens today only mark `interface` names. This batch
   adds none; highlighting of strings stays with the tree-sitter queries, as it is now.

### Language-server features

4. **Proposed.** Completion in a hole uses the call-argument machinery of ordinary calls. The
   candidate set is the resolved `interpolate` overloads for the (builder, value type) pair,
   filtered by the labels already written. Nothing about `width` or `currency` is known to the
   server; the labels come from the overload parameters, so a package's own overloads complete the
   same way.
5. **Proposed.** Hover and go-to-definition on `\(` and on a label resolve to the overload, the
   same as on a call. Go-to-definition on a type prefix goes to the `FromInterpolation` impl.
6. **Proposed.** Selection range expands from the text inside a hole to the hole, the argument list,
   and the whole literal. Folding collapses a multiline literal to its first line. Both reuse
   `nieve_syntax`'s `selection.rs` and `folding.rs` with the new node names.
7. **Proposed.** Diagnostics are reported from the shared decoder, so the editor and `nieve check`
   give identical ranges. A multiline error points at the line that violates the margin, and an
   escape error points at the escape.
8. **Proposed.** Code actions in the table above join `docs/reference/lsp/code_action.md`. Each is
   an edit computed from the syntax tree and the diagnostic, so none needs the language server to
   run for `nieve check` to be correct.

### Embedded languages

9. **Proposed.** A target attaches an editor service to its fixed text with the existing
   `#[tooling::embedded(parameter: text, service: ...)]` on its `append_literal` method
   ([03](03-typed-interpolated-literals.md#segment-validation), rule 17). The service receives each
   text part and its position, and returns tokens, completions and diagnostics for it. The
   attribute is stored as `main` documents it ("no tool runs the service yet"); this batch adds
   the first consumer: the language server finds it by reflection on the target's
   `append_literal`.
10. **Proposed.** Embedded services run only in the editor. `nieve check` never invokes one, per
    `docs/typed_literals.md` §7: tooling must not be required for correctness. The compile-time
    check for fixed text is `InterpolationSegments`.
11. **Proposed.** Highlighting inside a hole always wins over the embedded language, because the
    hole is Nieve code. The embedded service sees the text part with each hole replaced by a
    placeholder token it can recognize, so it can tell a value position from a keyword position.

### Formatting

12. **Proposed.** No formatter exists on `main`. When one does, it never changes the text of a
    string, the margin or line breaks of a multiline literal, or the choice among `"..."`,
    `"""..."""` and a raw form. It formats the code inside a hole as it does anywhere else.

### Reference documentation

13. **Proposed.** `nieve docs string` and the site reference show the new forms, the escape table,
    and the interpolation rules. A topic page is added for text types
    (`docs/reference/syntax/text.md`) and listed in `meta.json`. The embedded reference
    (`nv::syntax::string` aliases) gains `interpolation`, `raw`, `multiline`, `char` and `bytes`.

## Repo notes

- `crates/nieve_syntax/src/highlight.rs` maps `"string"` to `HighlightKind::String` and has no case
  for any other string node. `completion.rs`, `folding.rs` and `selection.rs` switch on node kinds
  in the same way and need the same new names.
- The language server's `semantic_tokens.rs` returns `INTERFACE` only, so no token-type work is
  needed there.
- `docs/reference/lsp/hover.md` is a table of targets; the new rows above are added to it.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Hole completion uses the resolved overloads' labels; no server special case | Proposed |
| 2 | Hover and navigation on holes and prefixes resolve to declarations | Proposed |
| 3 | One shared decoder gives identical ranges in the editor and `nieve check` | Proposed |
| 4 | Code actions for the interpolation, coercion, raw and multiline fixes | Proposed |
| 5 | Embedded services attach with `tooling::embedded`; never run by `nieve check` | Proposed |
| 6 | A formatter, when it exists, never touches literal text | Proposed |
