# Report for 001 Review the open strings PRs

## Result

Review is done. Draft PRs #152, #154, #156, and #157 were compared with the stack plan in `strings/00-overview.md` and with the decisions in `STATE.md`. No branch was changed, pushed, or commented on. The scratch worktree is still at `nieve-review-001`, on `str/04-interpolation` (`666fc30`). The main checkout and `nieve-strings-impl` were left untouched.

`cargo test --workspace` on #157 passed. The suite does not cover the defects below. One high finding: a zero-hash raw string that ends in an odd number of backslashes is rejected. Four medium findings and four low findings are listed under Findings.

## Changes

Review only. Nothing was committed or pushed.

| PR | Branch | Head | Base |
| :--- | :--- | :--- | :--- |
| [#152](https://github.com/dxkbroom/nieve/pull/152) | `str/01-lexical-forms` | `61841ca` | `main` `142b3eb` |
| [#154](https://github.com/dxkbroom/nieve/pull/154) | `str/02-text-types` | `f83644a` | #152 |
| [#156](https://github.com/dxkbroom/nieve/pull/156) | `str/03-display-debug` | `2426e1d` | #154 |
| [#157](https://github.com/dxkbroom/nieve/pull/157) | `str/04-interpolation` | `666fc30` | #156 |

## Checks

`cargo test --workspace` in `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve-review-001` at `666fc3053d8fbceac62a423929d139d1c660c722` (`str/04-interpolation`).

- Exit code 0. Wall time 642 seconds.
- 433 tests passed, 0 failed, 3 ignored.
- Ignored tests are the three `nieve_session` timing probes (`latency_report`, `large_file_report`, `first_hover_report`). They were not run.
- Passing crates with tests: CLI 30, `nieve_analysis` 191, `nieve_base` 12, `nieve_embed` engine 11 plus 1 doctest, `nieve_lsp` 32, `nieve_markdown` 7, `nieve_session` 100, `nieve_syntax` 49.

An earlier `cargo test --workspace --offline` was aborted during the dependency compile. The result above is from a second run, which rebuilt and finished.

Clippy, `cargo fmt`, `mise run nvim:test`, the site build, `rumdl`, `tree-sitter test`, and the 8,000-function benchmark were not run. This task asks only for the workspace tests.

## Deviations and decisions

Recorded so the plan and the branches can be matched. These are splits the PR text already names, or places where `STATE.md` overrides the design doc.

- **#152.** `Char` and `Bytes` are declared and exported from the prelude here, so the new literals type-check. The plan puts their APIs in part 2. Char and byte literals are absent from patterns (`patternForms` in `grammar.js` lists string and raw string only).
- **#154.** `StringBuilder` is `pub type StringBuilder;` with intrinsic methods. That matches `STATE.md` (`pub type StringBuilder;`, bundled only). The design doc's `#[compiler::primitive("string_builder")]` form is the one that lost. `Text` is removed. `String` is not iterable, and the diagnostic offers `.chars()`, `.graphemes()`, and `.bytes()`. `decode_utf8` returns `Result` (finding 6).
- **#156.** `Display` writes into `StringBuilder` and is not derived. `Debug` derives from an empty impl. Float formatting has unit tests for the ECMAScript thresholds, and those tests passed. `StringBuilder` is also in the prelude (finding 7). `Report`'s `Debug` prints `self.error()` only. Rule 6 in `06-display-and-debug.md` says the same. The repo note about attachments has no accessor on this tree.
- **#157.** Unprefixed interpolation lowers in `nieve_syntax` to `StringBuilder::new`, `append`, `nv::op::interpolate`, and `build`. `InterpolationBuilder` and `FromInterpolation` are left for part 5. The plan text for part 4 names both traits. The PR text moves them. Prefixed holes such as `Markdown "\(name)"` still go through `literal()` and fail as `nv::syntax::string_escape` ("this literal cannot hold" an interpolation) until part 5. Provider supply includes the package that owns any non-generic parameter type (`operations.rs` around line 317). `Type::Applied` is skipped, so `Option<Money>` does not by itself publish an overload. Lint levels are `Warn` for `redundant_interpolation` and `concat_chain`.
- **Docs.** `docs/reference/syntax/string.md` and `operations.md` still describe the old language. The plan updates them in part 8.
- **Evaluator.** Most new intrinsics (`string.*`, `format.pad`, `format.radix`, `grapheme.of`, builder methods) have declarations and no evaluator arm. Part 6 is the planned place. The grapheme, hex, and base64 literal checks do have arms, which is what compile-time literals need now.

## Findings

### #152 `str/01-lexical-forms`

#### 1. A raw string ending in `\` is rejected

- **Severity:** high
- **File:** `crates/nieve_analysis/src/semantic/literals.rs:216`
- **What:** `ends_with_escape` is documented as ignoring raw literals, then returns early only when `prefix > 1`. A zero-hash raw string is decoded with prefix `1` (`quoted_body` at line 144). `b"..."` also uses prefix `1` and really does have escapes, so the length check cannot tell them apart. An odd run of backslashes before the closing quote marks the string unterminated. `r"\"` is one backslash. `r"C:\"` is a Windows directory. Both are valid under rule 6 of `01-literals-and-escapes.md` (`\` is an ordinary character). The scanner closes them at the quote. The decoder then reports `nv::syntax::unterminated_string`. Hashed raw strings (`r#"..."#`, prefix ≥ 2) and `br"..."` (prefix ≥ 2) take the early return, so they work. `raw_strings_take_no_escapes` (line 696) never uses a trailing backslash.
- **Suggested fix:** Pass an explicit "this form has escapes" flag into `quoted_body`, and set it false for every `Raw` and `RawBytes` form. Add decoder tests for `r"\"`, `r"C:\"`, and `r"\\"`.

#### 2. A bad byte literal is reported as a char-length error

- **Severity:** low
- **File:** `crates/nieve_analysis/src/semantic/literals.rs:176`
- **What:** `b''` and `b'ab'` use `Code::SyntaxCharLiteralLength`. The message says "a byte literal holds exactly one byte". The declared diagnostic (`syntax.nv` line 12) describes a char literal. There is no byte-length example under `examples/syntax/invalid/`.
- **Suggested fix:** Add `nv::syntax::byte_literal_length` and an invalid example, or widen the existing diagnostic's text so it names byte literals too.

#### 3. Control and bidi errors have no rewrite

- **Severity:** low
- **File:** `crates/nieve_analysis/src/semantic/literals.rs:241`
- **What:** Rule 20 of `01-literals-and-escapes.md` gives each of these errors a fix that rewrites the character as `\u{...}` (or `\xHH` in a byte literal). `check_raw_character` only builds a `LiteralError`. Callers in `semantic/core.rs:155` and `resolve/evaluation.rs:708` report that code and message. `not_iterable` in part 2 already attaches edits, so this is the same mechanism.
- **Suggested fix:** Attach a replacement of the raw character with the escape, on the same span. For a raw string, the message already says to build the value another way. That case can stay without a one-character edit.

#### 4. The literal checker and `Debug` disagree on bidi marks

- **Severity:** low
- **File:** `crates/nieve_analysis/src/semantic/literals.rs:241` and `crates/nieve_analysis/src/eval/format.rs:102`
- **What:** The checker rejects U+202A–U+202E and U+2066–U+2069, the set in rule 20. `quote_string` also escapes U+061C, U+200E, and U+200F. A literal can contain a raw U+200E, and its `Debug` form then writes `\u{200e}`. The source and the debug text are different strings.
- **Suggested fix:** Reject the same three scalars in `check_raw_character`, with `string_bidi_control`. That matches the quoter and still fits the "no raw bidi" decision.

### #154 `str/02-text-types`

#### 5. Hex literals allow a single space only

- **Severity:** low
- **File:** `crates/nieve_analysis/src/eval/intrinsic.rs:344`
- **What:** `hex_bytes` skips one `0x20` between pairs. `#:hex("7f  45")` and a newline between pairs fail `is_hex`. A trailing space is accepted because the loop ends once the space is consumed and the remainder is empty. The literal's doc says spaces between pairs are allowed.
- **Suggested fix:** Skip a run of ASCII spaces between pairs, and reject a trailing space the same way a leading space is rejected. Extend `hex_pairs` for two spaces, a trailing space, and a newline.

#### 6. `decode_utf8` returns `Result`, while the rules say it throws

- **Severity:** low
- **File:** `crates/nieve_core_lib/nv/src/text.nv:364`
- **What:** The method is `decode_utf8(self) -> Result<String, Utf8Error>`. Rule 11 and the bullet under the snippet in `04-text-types.md` say `-> String throws Utf8Error`. The snippet's function returns `Result` and uses `data.decode_utf8()` as that result, so the snippet and the rule disagree. The PR follows the snippet. `Utf8Error` stays out of the prelude, which matches the PR text.
- **Suggested fix:** Pick one and make the rule, the bullet, and the signature match. `Result` is what the snippet type-checks as.

### #156 `str/03-display-debug`

#### 7. `StringBuilder` is in the prelude

- **Severity:** medium
- **File:** `crates/nieve_core_lib/nv/src/prelude.nv:5`
- **What:** The prelude exports `StringBuilder`. Rule 22 of `04-text-types.md` keeps it imported, the way `Markdown` is. `STATE.md` lists the prelude additions as `Char`, `Grapheme`, `Bytes`, `Display`, `Debug`, and `debug`. A user type named `StringBuilder` now gets `shadows_prelude`. `Display.display` names `StringBuilder` unqualified, which is why the export was added.
- **Suggested fix:** Write the trait method as `nv::text::StringBuilder` and drop `StringBuilder` from the prelude export. Impls in examples then import it, as `text_interpreters.nv` already imports `Markdown`.

### #157 `str/04-interpolation`

#### 8. A hole plus `\u{10ffff}` fails to decode

- **Severity:** medium
- **File:** `crates/nieve_analysis/src/semantic/literals.rs:590`
- **What:** `interpolation_parts` picks a sentinel that is absent from the raw source, defaulting to U+10FFFF, and splices it in for each hole. `\u{10ffff}` in the source is the escape text, so it does not count as the character. After `decode`, the escape becomes the sentinel, `split` yields the wrong number of parts, and the literal is `nv::syntax::string_escape` ("cannot separate the text of this interpolated string"). Any one of the four sentinels is enough. The decoder tests call `decode` only. Nothing calls `interpolation_parts`.
- **Suggested fix:** Stop using a character that an escape can produce. Decode each text segment with the existing escape and margin rules, or choose the sentinel from `\u{...}` values that this literal actually decodes to, and fail the choice when every candidate is used. Add a test whose source contains `\u{10ffff}` and one hole.

#### 9. A hole that is the whole line of an indented multiline string is an indent error

- **Severity:** medium
- **File:** `crates/nieve_analysis/src/semantic/literals.rs:537`
- **What:** Rule 18 of `01-literals-and-escapes.md` applies the margin to text parts only, and the inside of `\(...)` may span lines. `interpolation_parts` replaces the whole hole, newlines included, with one sentinel (line 603). `decode_multiline` then requires every non-blank line to start with the margin. A line whose only content is the hole becomes a line that is just the sentinel. Inside a function the closing `"""` is indented, so that line is `nv::syntax::string_indent`.

```nieve
function f(_ name: String) -> String {
    """
\(name)
    """
}
```

`examples/semantics/valid/interpolation.nv` keeps margin text on every line that survives the splice (`    Dear \(name),`), so the corpus stays green.
- **Suggested fix:** After the sentinel is substituted, treat a line as blank when deleting sentinels leaves only spaces and tabs. Keep the margin check for any line that still has other text.

#### 10. Hole errors are rewritten into `not_interpolatable`

- **Severity:** medium
- **File:** `crates/nieve_analysis/src/semantic/resolve/interpolation.rs:122`
- **What:** A `NoMatch` on the lowered call is rewritten as follows. A label outside the bundled list becomes `argument_label`. Every other `NoMatch` becomes `not_interpolatable`, including the sentence that says to implement `Display`. `&&` binds tighter than `||` on the condition at line 122, so an `ambiguous_call` with no labels is rewritten the same way. Two cases:
  - `\(n, radix: .Hex, places: 2)`. No single bundled overload has both labels, resolution is `NoMatch`, and both names are in `BUNDLED_LABELS`. The diagnostic tells the user to implement `Display` for `Int`.
  - Two unlabeled `interpolate` overloads for the same value type. The tie should stay `nv::semantic::ambiguous_call` (rule 7 of `02-interpolation.md`). It is reported as `not_interpolatable`.
- **Suggested fix:** Rewrite `TraitBound` that mentions `Display` into `not_interpolatable`. Leave `ambiguous_call` alone. When the labels match no overload, report `argument_label` and name the labels this value type does not take, including labels that are bundled for a different type.

## Problems and open questions

Nothing blocks the rest of the stack. These are for the planner.

1. Confirm finding 6: `decode_utf8` returns `Result`, or it throws.
2. Confirm finding 7: `StringBuilder` stays out of the prelude, or the state list grows.
3. Part 4's plan item still names `InterpolationBuilder` and `FromInterpolation`. The branch defers them to part 5 and hardcodes `StringBuilder`. That is coherent if part 5 is the prefixed form. Prefixed holes are errors until then.

The passing test run does not exercise findings 1, 8, 9, or 10. The raw-string tests stop at `r"C:\temp\new"`, which does not end in a backslash.

## Next

Fix finding 1 on `str/01-lexical-forms` before anything stacks on it further. Findings 8, 9, and 10 can land on `str/04-interpolation`. Finding 7 is a one-line prelude change plus example imports, on `str/03-display-debug`. Part 5 can keep going in the busy worktree once those four are accepted or explicitly deferred. Re-run `cargo test --workspace` on the fixed heads. The ignored latency probes and the 8,000-function benchmark were not part of this review.
