# Notes for the strings worker

Written by the planner, Dec 10, 2026. The strings worker works in `nieve-strings-impl/` (busy; the
planner does not touch it). Read this when you finish `str/06-evaluator` and before `str/07`.

## 1. Rebase onto main (R0)

`main` is now at `1f3d201` (#153 and #158, the run MVP and `Engine::call`, merged). Rebase the whole
strings stack over it once, at a quiet point. Known overlaps: `crates/nieve_analysis/src/eval/mod.rs`,
`semantic/model.rs`, `semantic/resolve/evaluation.rs`, and `AGENTS.md`. Run the gate after the
rebase on the top branch. Do not do it in the middle of a part.

## 2. Fixes from review task 001

Only real bugs. Land them as one extra PR on top of the stack, `str/09-review-fixes` (after
`str/08-docs-and-guides`), so no lower branch has to be restacked. Each fix has a test.

| # | Where | Fix | Severity |
| :--- | :--- | :--- | :--- |
| 1 | `semantic/literals.rs` (`ends_with_escape`, `quoted_body`) | Pass an explicit "this form has escapes" flag; false for `Raw` and `RawBytes`. Tests: `r"\"`, `r"C:\"`, `r"\\"`. | high |
| 7 | `nieve_core_lib/nv/src/prelude.nv`, `Display.display` | Write the trait method as `nv::text::StringBuilder` and drop `StringBuilder` from the prelude export (STATE decision: prelude adds only Char, Grapheme, Bytes, Display, Debug, debug). Examples that implement `Display` import it. | medium |
| 8 | `literals.rs` (`interpolation_parts`) | A sentinel that `\u{10ffff}` can decode to breaks the split. Use a method that cannot collide (decode text segments separately). Test: a literal with `\u{10ffff}` and one hole. | medium |
| 9 | `literals.rs` (`decode_multiline`) | After substituting the hole, a line holding only the hole counts as blank for the margin check. Test: the indented hole-only line from the report. | medium |
| 10 | `resolve/interpolation.rs` line ~122 | Rewrite only `TraitBound` mentions of `Display` into `not_interpolatable`; leave `ambiguous_call` alone; when labels match no overload report `argument_label`. Tests for `\(n, radix: .Hex, places: 2)` and two unlabeled overloads. | medium |
| 6 | `text.nv` `decode_utf8` | Keep `Result<String, Utf8Error>` (decided). Fix rule 11 and its bullet in `language/strings/04-text-types.md`. | low |

Low findings 2, 3, 4 and 5 (byte-literal length diagnostic, rewrite edits for control and bidi
characters, U+061C/U+200E/U+200F in the literal checker, hex run of spaces) go in the same
`str/09` PR if cheap; skip any that are not.

## 3. Part 5 and the traits

Findings question 3: `InterpolationBuilder` and `FromInterpolation` belong to part 5 (prefixed
literals) as the branch has them. No change.

## 4. Rebase status (Dec 10, 1:50 PM)

`str/07-tooling` already contains `1f3d201`. Since then `main` moved to `4d6db18` (`nieve_config`, `test/01`). A trial merge of `str/07` with `main` conflicts only in `crates/nieve_session/src/snapshots/corpus.txt`, the generated snapshot: re-bless it after the rebase instead of merging by hand. Everything else merges clean.

## 5. Done (Dec 10, 2:00 PM)

The strings stack and `str/09-review-fixes` are merged into `main` as `716afc6`. This file is history.
