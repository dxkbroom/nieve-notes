# Stack 04: Lambdas

## Goal

Lambdas are first-class function values. Writers can use implicit
parameters (`$0`, `$1`, …), explicit parameters (`{ a, b -> ... }`),
and trailing-lambda calls (`users.filter { $0.active }`). A lambda is
typed from the function type it is passed into.

## Depends on

02 Function types (needed to type a lambda and to write expected types
such as `function(_ value: T) -> U`).

## Can run alongside

03 Methods. Do not start 07 or 08 grammar until this stack has
introduced the dollar-sign token family (or land PR 1 first and let
those stacks rebase onto it).

## Current tree (main `492115b`)

There are no lambdas. `docs/reference/syntax/overview.md` lists them
as proposed. `grammar.js` has no lambda expression and no trailing
block argument. `block` is only a statement/expression block.
Identifiers are `[a-zA-Z_][a-zA-Z_0-9]*`, so `$` is not an identifier
yet.

Today's pipeline topic is the name `_` (`resolve.rs` treats
`Expr::Name("_")` inside a pipeline as the piped value). Stack 07
replaces that with `$$`. Do not reuse `_` as a lambda parameter
syntax.

`stacks/callables-design-input.md` §3 is the design source. Rewrite
any `(User) -> B` / `(Int) -> Int` examples to `function(...)` in
shipped docs.

## Decisions

- Implicit parameters are zero-indexed and real bindings. Repeated
  `$0` is the same argument. Parameters can be reordered or ignored
  (`{ subtract($1, $0) }`).
- Explicit parameters: `{ user -> ... }` and
  `{ accumulator, value -> ... }`. The precise named-parameter
  grammar should follow ordinary parameter style where it is already
  settled; do not invent a new label system here.
- Explicit and implicit parameters cannot be mixed in one lambda.
- `$0` binds to the nearest enclosing lambda. To use an outer
  argument, name it explicitly. No special outer-parameter syntax.
- Trailing lambdas are ordinary last arguments, not a different
  execution model: `users.filter { $0.active }` means
  `users.filter({ $0.active })`.
- Argument labels on trailing lambdas, and multiple trailing lambdas,
  remain open. Conservative default for this stack: a single trailing
  lambda fills the last parameter. Do not invent extra trailing-lambda
  label syntax until that is decided.
- This stack introduces the dollar-sign *tokens* `$`, `$$`, and `$n`
  so later stacks do not fight the lexer. Only `$n` gets meaning here.
  `$` and `$$` should parse as tokens (and can be an error if used
  outside their later contexts), but their semantics belong to 07 and
  08.
- String interpolation's interaction with `$` is still open; do not
  add interpolation here.

## Per-item AST

Typing lambdas and trailing calls lives in `infer_body` and resolve.
Follow the per-item query shape. Use a clean worktree of `main`,
rebased onto 02 (and the latency stack if it has merged). See
`00-overview.md`.

## PR stack

### 1. Dollar tokens and lambda grammar

- **Scope.** Add tokens for `$`, `$$`, and `$n` (`$0`, `$1`, …). Add
  lambda expressions: a block in value position with either implicit
  `$n` uses or an explicit `{ a, b -> ... }` header. Parse trailing
  lambdas after a call. Mixing an explicit header with `$n` in the
  same lambda should parse only far enough to diagnose later, or be a
  parse error if that is cleaner.
- **Files.** `crates/tree-sitter-nieve/grammar.js` and generated
  parser files, `crates/nieve_syntax/src/ast.rs`,
  `crates/nieve_syntax/src/ast/lower.rs`, highlights.
- **Tests.** Parse / lower / reparse / recovery, including nested
  lambdas and `filter { ... }` vs `filter({ ... })`.
- **Docs.** Wait for PR 4.

### 2. Contextual typing and scopes

- **Scope.** A lambda inhabits the expected function type: parameter
  types and, when possible, arity come from that type. `$n` is a
  binding in the nearest lambda. Diagnose mixed explicit/implicit
  parameters, an `$n` past the expected arity when arity is known,
  and a standalone lambda that cannot be typed without an annotation
  (`let double: function(_ x: Int) -> Int = { multiply($0, 2) }`).
  Captures are lexical; keep the rules simple and document anything
  left open (return semantics of a non-tail lambda, unused implicit
  parameters).
- **Files.** `crates/nieve_analysis/src/semantic/resolve.rs`,
  `crates/nieve_analysis/src/semantic/inference.rs`,
  `crates/nieve_analysis/src/db/bodies.rs`.
- **Tests.** The examples in `callables-design-input.md` §3, rewritten
  with `function(...)` types, in session tests. Nested `$0` shadows
  the outer one; naming the outer parameter works.
- **Docs.** Wait for PR 4.

### 3. Trailing lambdas in checking and IDE

- **Scope.** A trailing lambda is the last argument of the call.
  Completion and signature help should treat it as such. Stay with
  one trailing lambda filling the last parameter.
- **Files.** Resolve / call checking, `crates/nieve_analysis/src/db/ide.rs`,
  `crates/nieve_analysis/src/syntax/signature_help.rs`,
  `crates/nieve_analysis/src/syntax/call.rs`.
- **Tests.** `ide_tests.rs` plus diagnostics for a trailing lambda
  when the last parameter is not a function type.
- **Docs.** Wait for PR 4.

### 4. Docs: `docs/lambdas.md`

- **Scope.** Materialize `docs/lambdas.md` from
  `stacks/callables-design-input.md` §3, using `function(...)` types
  everywhere. Note the conservative trailing-lambda rule and the open
  questions (labels, multiple trailing lambdas, standalone generic
  inference). Link it from `docs/callables.md` and
  `docs/reference/syntax/overview.md`.
- **Files.** `docs/lambdas.md`, `docs/callables.md`,
  `docs/reference/syntax/overview.md`, maybe a short syntax page under
  `docs/reference/syntax/`.
- **Tests.** `rumdl check`.
- **Acceptance for the stack.** `users.filter { $0.active }`,
  `{ multiply($0, $0) }`, `{ a, b -> ... }`, and the nested-scope
  examples type-check. Mixing implicit and explicit parameters is an
  error. Checks in `00-overview.md` pass.

## Out of scope

`$` holes (08), `$$` pipeline topics (07), receiver lambdas, cascades,
scope functions, UFCS, string interpolation, `pipe()` / `flow()`.

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
