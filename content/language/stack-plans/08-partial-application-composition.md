# Stack 08: Partial application and composition

## Goal

`$` holes specialize an existing callable, preserving remaining
labels and defaults, and evaluating bound arguments once at
construction. `>>` composes callable values into a new callable.
`pipe()` and `flow()` are not in this stack.

## Depends on

02 Function types, 04 Lambdas (dollar tokens, and lambdas as adapters
for labeled later stages), and 07 Pipelines (so `|>` and `>>` are
specified next to each other, and the dollar-sign family is complete).
This is the hardest typing work; it goes last.

## Can run alongside

Nothing in this series. Start after 07 has landed, or rebase onto it.

## Current tree (main `492115b`)

There are no `$` holes and no `>>`. `Expr::DefaultArgument` exists
for omitted default *parameters*, not for partial-application holes.
Function types from stack 02 must already carry labels. Dollar tokens
come from stack 04. Composition examples in
`stacks/callables-design-input.md` §6–§8 still use short
`(Int, Int) -> String` forms in places; shipped docs must use
`function(...)`.

## Decisions

- Each `$` introduces a distinct remaining parameter.
  `multiply($, $)` is binary. Multiplying a value by itself is
  `{ multiply($0, $0) }`, not `multiply($, $)`.
- Remaining parameters keep their external labels, order, types,
  unbound defaults, and thrown errors. Partial application does not
  turn a labeled parameter into a positional one:
  `connect(host: "localhost", port: $)` is still called as
  `connect_local(port: 8080)`.
- Bound arguments are evaluated when the specialized callable is
  built, not on each later call. That is the difference from a
  lambda that calls `load_token()` in its body. Effects of evaluating
  bound arguments belong to construction; effects of the original
  callable belong to later invocation.
- Preserving unbound defaults is the preferred rule. Whether writing
  `$` on a defaulted parameter keeps or drops that default is still
  exploratory; pick "preserve the default unless the hole is meant to
  force the parameter to be required," document the choice, and keep
  it consistent.
- `>>` takes callables and produces a callable. It does not insert
  arguments the way `|>` does. A call still means a call:
  `multiply(2)` is not implicit partial application.
- The composed callable keeps the first stage's input signature
  (labels included) and the last stage's return type. Each later
  stage must accept the previous result as a single supplied
  argument. A labeled later parameter needs an explicit adapter,
  usually a lambda.
- Thrown errors from the stages combine (ordinary unions, the way
  `throws` already works). Do not specify how requirements combine;
  requirements in function types are still open and must be left
  alone.
- No automatic currying, no backward composition, no `curry()` /
  `uncurry()`, no `pipe()` / `flow()` (those wait on variadic
  generics).

## Per-item AST

Derived signatures, overload choice, and effect sets belong in
`function_signature` / `infer_body` / `function_effects` as per-item
queries, not as textual rewrites. Hover should be able to show a
derived signature and the original declaration (see
`callables-design-input.md` §10). Use a clean worktree of `main`,
rebased onto 02, 04, and 07. See `00-overview.md`.

## PR stack

### 1. `$` holes: parse and type

- **Scope.** Parse `$` as a hole in argument position (the token
  already exists from 04). Lower a call that contains one or more
  holes to a partial-application expression, not to an immediate
  invoke. Each hole becomes a remaining parameter with the original
  label and type. Reject `$` outside a call argument if that is not
  already an error.
- **Files.** AST / lower if a new `Expr` variant is needed,
  `resolve.rs`, `inference.rs`, `types.rs` (`FunctionType` labels).
- **Tests.** `let double = multiply($, 2)`, `multiply($, $)` vs
  `{ multiply($0, $0) }`, and
  `connect(host: "localhost", port: $)` keeping the `port` label.
- **Docs.** Wait for PR 4.

### 2. Evaluation of bound arguments and defaults

- **Scope.** Evaluate bound arguments once, at construction. Preserve
  unbound defaults as decided above. If a bound argument throws, that
  throw happens when the specialized callable is built. Hover / inlay
  should show the derived function type.
- **Files.** Resolve / effects, `crates/nieve_analysis/src/db/ide.rs`,
  maybe `crates/nieve_session/src/ide.rs`.
- **Tests.** The `load_token()` contrast from the design doc
  (`send_message($, token: load_token())` vs a lambda). A defaulted
  remaining parameter can still be omitted at the later call site if
  defaults are preserved. `ide_tests.rs` for hover on the derived
  callable.
- **Docs.** Wait for PR 4.

### 3. `>>` composition

- **Scope.** Parse and type `>>` with a precedence that sits cleanly
  next to `|>` (document it). Composition runs factories during
  construction (`create_normalizer(config) >> trim`) and the
  resulting callables on invocation. Later stages that need a labeled
  argument use a lambda adapter. Merge `throws` sets. Diagnose a
  later stage that cannot accept the previous result.
- **Files.** `grammar.js` and generated parser files, AST, lower,
  highlights, resolve, effects.
- **Tests.** `trim >> lowercase >> replace($, "-", with: "_")`,
  `add >> to_string` keeping `add`'s input (two positional `Int`s)
  and returning `String`, and a labeled later stage that requires an
  adapter. A mistaken `multiply(2)` in a composition is a call, not a
  hole.
- **Docs.** Wait for PR 4.

### 4. Docs: refresh `docs/callables.md`

- **Scope.** Update `docs/callables.md` so it is the specification for
  first-class references, partial application, composition, and
  derived signatures, as
  `stacks/callables-design-input.md` §13 outlines. Use
  `function(...)` types everywhere. Point at `docs/lambdas.md` and
  `docs/value_flow.md`. Record UFCS as considered and rejected.
  Explicitly defer `pipe()` and `flow()` until variadic generics.
  Include the non-goals table from the design doc §11.
- **Files.** `docs/callables.md`, `docs/signatures.md` if derived
  signatures belong there too, `docs/reference/syntax/overview.md`,
  `docs/effects.md` only for how `throws` unions propagate through
  `>>`.
- **Tests.** `rumdl check`.
- **Acceptance for the stack.** The specialization and composition
  examples in the design doc §6–§9 type-check with `function(...)`
  types. Checks in `00-overview.md` pass.

## Out of scope

`pipe()`, `flow()`, automatic currying, `curry()` / `uncurry()`,
backward composition, requirements in function types, variadic
generics, extension methods, UFCS, string interpolation, receiver
lambdas and cascades.

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
