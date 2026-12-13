# Stack 05: Never and throw

## Goal

Close the remaining gaps around `Never` and `throw`. Both already
exist on `main`. This stack makes `Never` acceptable wherever a value
of type `T` is required, so `throw` works in expression position, and
it uses writable `throws` unions once stack 02 has provided them.

## Depends on

Nothing to start. Writable `throws A | B` in declarations needs the
type grammar from 02; if 02 has not landed, keep inferred unions as
they work today and add declared unions in a later PR of this stack
rebased onto 02. Expression-position `throw` inside Option methods
(`unwrap_or(throw(error))`) is illustrated with methods from 03, but
the `Never` rule itself does not have to wait on 03.

## Can run alongside

01 Enums and 02 Function types. It is small and should land before 06,
which relies on throw / `Never` already feeling solid.

## Current tree (main `492115b`)

Already on `main`:

- `pub type Never` in `crates/nieve_core_lib/nv/src/core.nv`,
  re-exported by the prelude
- `throw` in `crates/nieve_core_lib/nv/src/control.nv`:
  `pub function throw<E>(_ error: E) -> Never throws E`
- Inferred vs declared `throws`, hover / inlay `inferred_throws`,
  `nv::semantic::escaping_error` as a ceiling,
  `nv::semantic::unreachable_code` after `throw`
- `if` already accepts `Never` in one branch and takes the other
  branch's type (`resolve.rs`)
- `throws Never` is the explicit infallible contract
- Default / constant expressions cannot throw
- `EffectSet::label` already displays inferred unions as
  `throws A | B`, but the grammar still gives `throws` a single
  `type_name`

The showcase's proposed gap (`errors-stack-syntax.md` §3) is treating
`Never` as a bottom type in general expression position, for example
`unwrap_or(throw(error))`, not only in `if` branches and after a
semicolon.

## Decisions

- `throw(...)` is an ordinary call with type `Never` that throws `E`.
- `Never` inhabits every type `T` in expression position (bottom
  type). It does not erase the thrown error.
- Omitting `throws` still infers the thrown set. A declared `throws`
  remains a ceiling.
- `throws A | B` is writable once the type grammar allows unions
  (stack 02). Inferred unions already display that way.
- Contextual `.Variant` inside `throw` is the enum shorthand from
  stack 01, not a special `throw` form.
- Error values stay ordinary structs. A dedicated `error`
  declaration is not in this stack.

## Per-item AST

`function_effects` and `infer_body` already exist as per-item queries.
Keep them that way: a change to what one function throws should
re-run that function, callers whose effects change, and those files'
diagnostics, not every body. Use a clean worktree of `main`. See
`00-overview.md`.

## PR stack

### 1. `Never` as a bottom type

- **Scope.** In any position that expects type `T`, a `Never` value
  (including `throw(...)` as an expression) is accepted. Keep the
  existing `if`-branch behavior. Keep `unreachable_code` after a
  `throw` on the same path. Do not allow throwing defaults or
  constants.
- **Files.** `crates/nieve_analysis/src/semantic/resolve.rs`,
  `crates/nieve_analysis/src/semantic/types.rs` if a subtype /
  inhabitance helper is the clean place, `crates/nieve_analysis/src/semantic/effects.rs`.
- **Tests.** Session tests: `throw` as a tail expression in `if`, as
  an argument (`id(throw(E()))` or a local `let x: Int = throw(E())`),
  `throws Never` still rejects a throwing body, and defaults still
  cannot throw. If 03 has landed, add
  `(values |> get(at: 0)).unwrap_or(throw(error))`; otherwise use a
  function parameter of type `T` to show the same inhabitance rule.
- **Docs.** A short update to `docs/errors.md` §3.

### 2. Declared `throws` unions

- **Scope.** Once 02's type grammar is available, accept
  `throws A | B` on function declarations and treat it as a ceiling
  that includes both types. Inferring a subset is fine; inferring an
  error outside the ceiling is `escaping_error`.
- **Files.** Signature lowering, `function_effects`,
  `docs/errors.md` / `docs/effects.md` as needed.
- **Tests.** `effect_tests.rs` and diagnostics tests for a legal
  union ceiling, a too-narrow ceiling, and an inferred union when
  `throws` is omitted.
- **Docs.** `docs/errors.md`, `docs/effects.md`,
  `docs/reference/syntax/function.md` if the clause is documented
  there.
- **Acceptance for the stack.** The snippets in
  `errors-stack-syntax.md` §3 type-check or produce the stated
  diagnostics. Checks in `00-overview.md` pass.

If 02 has already shipped declared unions on function types, this PR
may only need declaration-site ceilings and tests.

## Out of scope

`try` / `try_report` (stack 06), `effect E`, `deferred T` as user
syntax, a dedicated `error` declaration, pattern matching on error
enums.

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
