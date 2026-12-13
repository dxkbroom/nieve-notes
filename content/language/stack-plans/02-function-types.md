# Stack 02: Function types and function values

## Goal

A function type is written with the full word `function`, carries
labels, a return type, and `throws`, and is a first-class value. A
named function can be stored, passed, and called through that value.
`throws A | B` and union type aliases are writable. There is no short
`(Int) -> Int` form.

## Depends on

Nothing.

## Can run alongside

01 Enums, 05 Never and throw, and grammar work for 03 Methods. Stack
04 Lambdas, 07 Pipelines, and 08 Partial application all need this
stack to land first.

## Current tree (main `492115b`)

Analysis already has an internal `Type::Function` /
`FunctionType` (`crates/nieve_analysis/src/semantic/types.rs`), used
to describe declared callables, but "the language has no syntax for
it yet." `FunctionType` stores parameter types, a return type, and an
`EffectSet`. It does not store labels.
`FunctionSignature.declared_type` already renders a string like
`function(Int, Int) -> Int throws InvalidRange` — without labels
(`crates/nieve_analysis/src/semantic/signature.rs`).

A function name in value position is not a typed value. Passing or
storing it and calling through a parameter reports
`nv::semantic::not_callable` (`resolve.rs`). `call_expression`
callees are an identifier, a `qualified_name`, or `Self`
(`grammar.js`), so `action(id)` parses, but checking rejects it.

`type_name` is a path plus type arguments. It cannot express a
function type or a union. `throws` takes a single `type_name`.
`EffectSet::label` already *displays* inferred unions as
`throws A | B`. User `type` aliases in a package currently report
`nv::semantic::type_declaration` ("primitive and alias declarations
are currently supplied by the bundled nv package") in `resolve.rs`.

`docs/signatures.md` §6 and `docs/callables.md` still contain short
`(Int) -> Int` examples in places. Rewrite those when the docs are
touched. `stacks/callables-design-input.md` has the same short form;
that file is input only.

## Decisions

- Spelling: `function(to name: String) -> String throws E`. Parentheses
  are a parameter list, not grouping.
- External labels are part of the type. The local binding name is not.
  `greet` (`function(to name: String) -> String`) does not inhabit the
  same type as `shout` (`function(_ text: String) -> String`).
- Defaults are not part of the type. `connect(host: String, port: Int
  = 443)` inhabits `function(host: String, port: Int) -> ...`. Calling
  the original declaration may omit `port`; calling through a function
  value must pass every slot the type lists.
- A throwing function does not inhabit an infallible function type
  (`nv::semantic::escaping_error`).
- Overloads are chosen from the expected type, or from other existing
  overload rules. Ambiguity is an error, not an arbitrary pick.
- `throws A | B` is writable, and `type Errors = A | B` is allowed.
- Requirements in function types, `effect E`, and an unlabeled
  positional adapter are left alone.

See `errors-stack-syntax.md` §2 for snippets.

## Per-item AST

Grammar and docs can start now. Making function values and assignability
work touches `function_signature`, `infer_body`, and resolve. Follow
the per-item query shape on current `main`, and rebase onto the latency
stack if it has merged. Use a clean worktree of `main`. See
`00-overview.md`.

## PR stack

### 1. Type grammar: `function(...)`, unions, and aliases

- **Scope.** Extend the type grammar so a type can be a function type
  or a union (`A | B`), including inside `throws` and `type` aliases.
  Parse labels, `->`, and `throws` in the function type. Do not parse a
  short `(Int) -> Int` form. Allow user type aliases (today they are
  rejected). No assignability checks yet beyond "it parses and lowers."
- **Files.** `crates/tree-sitter-nieve/grammar.js` and generated
  parser files, `crates/nieve_syntax/src/ast.rs`
  (`TypeName` will need a richer representation),
  `crates/nieve_syntax/src/ast/lower.rs`, highlights
  (`highlight.rs`, `editors/nvim/queries/nieve/highlights.scm`).
- **Tests.** Syntax parse / lower / reparse / recovery.
- **Docs.** Wait for PR 5, or a stub in
  `docs/reference/syntax/function.md`.

### 2. Labels on `FunctionType`

- **Scope.** Store external labels (and a positional-vs-labeled
  distinction) on `FunctionType`. Keep defaults off the type, including
  in `declared_type` strings. Render types as
  `function(to name: String) -> String throws E`.
- **Files.** `crates/nieve_analysis/src/semantic/types.rs`,
  `crates/nieve_analysis/src/semantic/signature.rs`,
  `crates/nieve_analysis/src/db/signatures.rs`, any renderer used by
  hover and inlay hints.
- **Tests.** `signature_tests.rs`: rendered declared types include
  labels and omit defaults. Existing signature tests should be updated
  if their strings change; show the before/after reason.
- **Docs.** None required.

### 3. Function values and calls through values

- **Scope.** A function name in value position has that function's
  type. It can be stored in a `let`, passed as an argument, and called:
  `action(id)`. Assignability requires labels, parameter types, return
  type, and `throws` to agree. A throwing value is rejected where the
  expected type lists no errors.
- **Files.** `crates/nieve_analysis/src/semantic/resolve.rs`,
  `crates/nieve_analysis/src/semantic/inference.rs`,
  `crates/nieve_analysis/src/db/bodies.rs`.
- **Tests.** The `apply(despawn, 7)` and `greet` / `shout` cases from
  `errors-stack-syntax.md` §2, in session diagnostics tests. Hover
  shows the function type (`ide_tests.rs`).
- **Docs.** None required.

### 4. Overload references

- **Scope.** `names.map(trim)` chooses an overload from the expected
  function type. Ambiguity produces a diagnostic, not a silent pick.
- **Files.** `resolve.rs`, `items_named` in
  `crates/nieve_analysis/src/db/lookup.rs` as needed.
- **Tests.** Session tests for a unique overload, an ambiguous
  reference, and a mismatch.
- **Docs.** None required.

### 5. Docs

- **Scope.** Rewrite every short `(Int) -> Int` example in the docs
  this stack touches to `function(...)`. Do not describe requirements
  in function types.
- **Files.** `docs/signatures.md` §6 (drop the experimental
  `= default` marker in the type), `docs/callables.md`,
  `docs/reference/syntax/function.md`,
  `docs/reference/syntax/parameter.md` if needed, `docs/effects.md`
  only if `throws` unions are documented there, a short alias note
  wherever type aliases live today.
- **Tests.** `rumdl check`.
- **Acceptance for the stack.** The snippets in
  `errors-stack-syntax.md` §2 type-check or produce the stated
  diagnostics. Checks in `00-overview.md` pass.

## Out of scope

Lambdas, `$` holes, `>>`, requirements in function types, `effect E`,
automatic currying, UFCS.

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
