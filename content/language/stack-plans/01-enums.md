# Stack 01: Enums

## Goal

User code can declare enums, construct variants, and use the contextual
leading-dot shorthand when the expected type is known. This stack does
not rewrite `Option` / `Result` (that is stack 06) and does not add
`match` or destructuring.

## Depends on

Nothing.

## Can run alongside

02 Function types, 05 Never and throw, and the grammar PRs of 03
Methods. Enum-method tests in 03 wait for this stack to land.

## Current tree (main `492115b`)

There is no `enum` declaration. `type` declarations exist
(`type_declaration` in `crates/tree-sitter-nieve/grammar.js`), and
`Option` / `Result` are opaque primitives in
`crates/nieve_core_lib/nv/src/outcome.nv`. Structs already use
comma-separated fields, including a trailing comma
(`struct_declaration`, `docs/reference/syntax/struct.md`).

`Type::name(...)` calls already parse (`call_expression` with a
`qualified_name` callee). Leading-dot expressions do not:
`field_expression` always has a base. `item_tree` / `item_ast` /
`struct_data` are the model for a new `enum_data` query
(`crates/nieve_analysis/src/db/items.rs`,
`crates/nieve_analysis/src/db/signatures.rs`).

`Type` today has `Struct(ItemKey)` and primitives, not an enum case
(`crates/nieve_analysis/src/semantic/types.rs`).

## Decisions

- Commas between variants, including a trailing comma.
- Unit, single positional payload (`Filled(T)`), and named-field
  payloads (`Moved { x: Int, y: Int }`).
- Named-field construction uses labeled calls, not Rust value-site
  braces: `.Moved(x: 0, y: 0)` and `Event::Moved(x: 0, y: 0)`.
- `.Some(x)` / `.None` when the expected type is known (return type,
  `let` annotation, parameter, argument, field, `throw` with a known
  error type, `if` branch with a known result type).
- Qualified form otherwise: `Option::Some(x)`, `Option::None` with no
  parentheses on a unit variant.
- `let nickname = .None` is an inference error. A mismatched payload is
  an argument-type error. An unknown variant is a new
  `nv::semantic::unknown_variant` (or reuse `unknown_function` if that
  is clearer).
- Variance (`enum Option<+T>`) is later.

See `errors-stack-syntax.md` §1 for snippets.

## Per-item AST

Grammar, AST, highlights, and docs can start now. `enum_data`,
construction, and `.Some` inference touch `item_tree`, `item_ast`,
`infer_body`, and `module_scope`. Follow the per-item query shape on
current `main`, and rebase onto the latency stack if it has merged.
Start from a clean worktree of `main`, not the dirty latency checkout.
See `00-overview.md`.

## PR stack

### 1. Parse enum declarations

- **Scope.** Add `enum` to the grammar, AST, and lowerer. Support unit,
  positional, and named-field variants, type parameters, `pub`, and
  commas including a trailing comma. No semantic checks yet.
- **Files.** `crates/tree-sitter-nieve/grammar.js` (and generated
  parser files), `crates/nieve_syntax/src/ast.rs`,
  `crates/nieve_syntax/src/ast/lower.rs`,
  `crates/nieve_syntax/src/highlight.rs`,
  `editors/nvim/queries/nieve/highlights.scm`. Add `enum` as a keyword
  in highlights.
- **Tests.** Parse, lower, reparse, and recovery tests in
  `crates/nieve_syntax`. `mise run nvim:test`.
- **Docs.** A short mention in `docs/reference/syntax/overview.md` is
  enough until PR 5, or wait and do docs in PR 5.

### 2. `item_tree` and `enum_data`

- **Scope.** Treat `enum` as a top-level item in `item_tree` /
  `item_ast`. Add `enum_data` next to `struct_data` (name, module,
  visibility, type parameters, variants and their fields). Names go
  through `module_scope`. Importing an enum uses the existing
  `types:` selector.
- **Files.** `crates/nieve_analysis/src/db/items.rs`,
  `crates/nieve_analysis/src/db/signatures.rs`,
  `crates/nieve_analysis/src/db/lookup.rs`,
  `crates/nieve_analysis/src/semantic/types.rs`,
  `crates/nieve_analysis/src/semantic/signature.rs`.
- **Tests.** `crates/nieve_session/src/signature_tests.rs` and
  `scope_tests.rs`: an enum's shape is queryable; a body edit does not
  re-run `enum_data`.
- **Docs.** None required.

### 3. Qualified construction

- **Scope.** `Slot::Filled(7)`, `Event::Moved(x: 0, y: 0)`,
  `Color::Blue` / `Option::None` without parentheses. Type-check
  payloads the way struct construction already works
  (`construction_tests.rs`, `records.rs`).
- **Files.** `crates/nieve_analysis/src/semantic/resolve.rs`,
  `crates/nieve_analysis/src/semantic/inference.rs`, maybe
  `crates/nieve_analysis/src/syntax/field_construction.rs`.
- **Tests.** Session diagnostics and construction tests for happy
  paths, label mismatches, and payload type errors.
- **Docs.** None required, or a stub in the new syntax page.

### 4. Contextual `.Variant` shorthand

- **Scope.** Parse a leading-dot variant (`.Filled(7)`, `.None`,
  `.Moved(x: 0, y: 0)`) and resolve it only when an expected type is
  known. Diagnose a missing expected type, an unknown variant, and a
  bad payload. `throw(.Empty)` works when the thrown type is known;
  that is the same rule, not a special form of `throw`.
- **Files.** Grammar and AST (new expression), `resolve.rs`,
  `infer_body`, highlights, completion
  (`crates/nieve_analysis/src/db/ide.rs`,
  `crates/nieve_analysis/src/syntax/`) so `.` after a known enum type
  offers variants.
- **Tests.** The cases in `errors-stack-syntax.md` §1, plus IDE
  completion tests in `crates/nieve_session/src/ide_tests.rs`.
- **Docs.** Wait for PR 5.

### 5. Docs and symbols

- **Scope.** Document the feature. LSP document symbols include enums
  and variants.
- **Files.** New `docs/reference/syntax/enum.md`; updates to
  `docs/errors.md` §2, `docs/reference/syntax/overview.md`,
  `docs/reference/syntax/struct.md` (parallel construction),
  `docs/architecture.md` if the query graph grows an `enum_data`.
- **Tests.** `rumdl check`; symbols tests if not already in PR 2.
- **Acceptance for the stack.** The snippets in
  `errors-stack-syntax.md` §1 (except Option/Result-as-enums) type-check
  or produce the stated diagnostics. Checks in `00-overview.md` pass.

## Out of scope

Pattern matching, `match`, destructuring, exhaustiveness, declaration
variance, rewriting `Option` / `Result`, methods on enums (stack 03 /
06).

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
