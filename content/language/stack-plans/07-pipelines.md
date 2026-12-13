# Stack 07: Pipelines

## Goal

Rewrite today's `|>` so it matches the value-flow design: `$$` is the
pipeline topic, the input is inserted as the first unlabeled argument
when `$$` is absent, bare callable stages work, and the input is
evaluated once. Pipelines do not look up methods implicitly;
`users |> $$.filter { $0.active }` is the explicit method form.

## Depends on

02 Function types (bare stages and function-valued stages), 03
Methods (`$$.method()`), and 04 Lambdas (trailing lambdas in a
stage, and the dollar-sign tokens). Rebase onto 04's token work
rather than adding a second lexer for `$$`.

## Can run alongside

06 Outcome and errors, after shared dependencies have landed.

## Current tree (main `492115b`)

Pipelines already parse:

```text
pipeline_expression: left _value_expression, then one or more
`|>` stages, each a call_expression or field_expression
```

(`crates/tree-sitter-nieve/grammar.js`). The AST is
`Expr::Pipeline { left, stage }`
(`crates/nieve_syntax/src/ast.rs`). Resolve threads the left-hand
value through `scope.pipe`. The topic today is the name `_`:
`Expr::Name("_")` inside a pipeline is the piped value
(`crates/nieve_analysis/src/semantic/resolve.rs`). Examples such as
`values |> get(at: 0)` and `"hello " |> concat(name)` exist in the
core library docs and in `errors-stack-syntax.md`.

Stages cannot be a bare function name (`|> trim`) or a `$$` reference.
There is no `$$` token until stack 04 adds the dollar-sign family.

`stacks/callables-design-input.md` §4 is the design source. Some
examples there still use `(Int) -> Int`; rewrite those in shipped
docs to `function(...)`. Method stages that the showcase wrote as
`|> _.unwrap_or(...)` become `|> $$.unwrap_or(...)`.

## Decisions

- When a stage does not mention `$$`, the input is inserted as the
  first argument, and only if that parameter has no external label.
  Nieve does not search for some other unlabeled parameter.
  `"localhost" |> connect(port: 8080)` is invalid when `connect`
  requires `host:`.
- `$$` is the current stage's input. Any use of `$$` in a stage
  disables automatic insertion.
- `$$` is a value, not textual substitution.
  `load_user() |> compare($$, $$)` evaluates `load_user()` once.
- Nested pipelines have their own topic. Outer `$$` is not implicitly
  captured across a lambda boundary (preferred initial restriction).
- A bare callable stage is allowed: `input |> trim |> lowercase`.
- `users |> filter { $0.active }` uses lexical lookup. `users.filter`
  uses the receiver type. `users |> $$.filter { $0.active }` is the
  explicit method form. The pipeline itself does not do method
  lookup.
- `$0` remains a lambda parameter; `$$` remains the pipeline topic.
- Backward piping is not adopted. Null-aware pipelines are not
  applicable.

## Per-item AST

This is resolver and inference work on `infer_body`. Follow the
per-item query shape. Use a clean worktree of `main`, rebased onto
02, 03, and 04. See `00-overview.md`.

## PR stack

### 1. Grammar: `$$`, bare stages, method stages

- **Scope.** Allow pipeline stages to be a call, a bare callable
  reference, a field / method call on `$$`, or another expression
  that mentions `$$`. Replace the `_` topic with `$$` in the parser
  and AST. Keep existing call-shaped stages parsing. Rebuild
  highlights.
- **Files.** `grammar.js` and generated parser files,
  `crates/nieve_syntax/src/ast.rs`,
  `crates/nieve_syntax/src/ast/lower.rs`, highlights.
- **Tests.** Parse / lower / reparse for the table in
  `callables-design-input.md` §4 (insertion vs `$$` vs
  `$$.method()` vs bare names).
- **Docs.** Wait for PR 4.

### 2. Insertion, labels, and single evaluation

- **Scope.** Implement first-unlabeled-parameter insertion, disable
  it when `$$` is present, reject insertion into a labeled first
  parameter, and evaluate the pipeline input once even when `$$`
  appears twice. Diagnose a bare or call stage that cannot accept the
  inserted value. Migrate existing `_` pipeline uses in the repo
  (`examples/`, `docs/`, tests, any `|>` in `nieve_core_lib`) to the
  new rules. If some current code relied on `_`, update it to `$$`.
- **Files.** `crates/nieve_analysis/src/semantic/resolve.rs`,
  `crates/nieve_analysis/src/semantic/inference.rs`, core-lib and
  example `.nv` files that use `|>`.
- **Tests.** Session tests for each row of the equivalence table, the
  invalid `connect` insertion, `load_user() |> compare($$, $$)`, and
  a regression test for `|> get(at: 0)` / `|> concat(...)`.
- **Docs.** Wait for PR 4.

### 3. Nested topics and method / trailing-lambda stages

- **Scope.** Nested pipelines bind `$$` independently. A lambda
  inside a stage does not implicitly capture the outer topic.
  `|> $$.method(...)` and `|> filter { $0.active }` type-check under
  the lookup rules above.
- **Files.** Resolve / inference, maybe IDE hover for intermediate
  pipeline types (`ide.rs`) if that is small enough to include.
- **Tests.** The nested `users |> filter { ... } |> map { $0.name |>
  trim() ... }` example from the design doc. A test that an inner
  lambda mentioning `$$` does not silently use the outer topic (it
  should be an error under the initial restriction).
- **Docs.** Wait for PR 4.

### 4. Docs: `docs/value_flow.md`

- **Scope.** Materialize `docs/value_flow.md` from
  `stacks/callables-design-input.md` §4, with `function(...)` types
  and `$$` instead of `_`. Update `docs/callables.md`,
  `docs/operations.md`, `docs/reference/syntax/operations.md`, and
  `docs/reference/syntax/overview.md`. Note that pipelines are
  complementary to methods, not mandatory.
- **Files.** The docs listed above.
- **Tests.** `rumdl check`.
- **Acceptance for the stack.** The design-doc equivalences hold,
  existing core-lib pipelines still type-check, and checks in
  `00-overview.md` pass.

## Out of scope

`$` holes and `>>` (stack 08), `pipe()` / `flow()`, backward piping,
automatic insertion into labeled parameters, UFCS, extension methods,
capturing an outer `$$` inside a lambda.

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
