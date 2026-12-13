# Stack 06: Option, Result, try, and Report

## Goal

`Option` and `Result` become ordinary enums in `nv::outcome`, with
inherent methods. `try(action)` turns thrown errors into a `Result`
(`try { }` is a trailing lambda). `Report` and `try_report` give
typed error occurrences with method helpers. No pattern matching.

## Depends on

01 Enums, 03 Methods, 04 Lambdas (for `try { }` and for `map` taking
a function value or lambda), and 05 Never and throw.

## Can run alongside

07 Pipelines, once both sides' dependencies have landed. Do not block
this stack on pipelines: method calls are enough.
`nickname |> $$.unwrap_or("Anonymous")` can be added in 07 or as a
small follow-up here after 07.

## Current tree (main `492115b`)

```nieve
// crates/nieve_core_lib/nv/src/outcome.nv
#[compiler::primitive("option")]
pub type Option<T>;
#[compiler::primitive("result")]
pub type Result<T, E>;
```

They are re-exported by `crates/nieve_core_lib/nv/src/prelude.nv`.
`Primitive::Option` and `Primitive::Result` live in
`crates/nieve_analysis/src/semantic/types.rs`. Several core operations
already return `Option` (for example `list.get` in
`crates/nieve_core_lib/nv/src/collections.nv`). `throw` is already in
`nv::control` and the prelude. There is no `try`, `Report`, or
`try_report`.

`deferred T` appears in `docs/signatures.md` §11 and `docs/errors.md`
§6 as an intrinsic convention. It must stay internal.

## Decisions

- `Option` / `Result` are enums with `Some` / `None` and `Ok` / `Err`.
  Construction uses `.Some(x)` / `.None` when the type is known, and
  `Option::Some(x)` / `Option::None` otherwise.
- Methods are in `impl` blocks, backed by `compiler::intrinsic` until
  a later stack can branch on variants. `Option` has `is_some`,
  `is_none`, `unwrap_or`, `or_throw(_ error: E)`, and `map`. `Result`
  has `unwrap_or`, `or_throw()` (no extra argument; throws the `Err`
  payload), `map`, and `map_err`. Qualified forms work too:
  `Option::unwrap_or(nickname, "Anonymous")`.
- If `map`'s transform throws, those errors propagate as ordinary
  thrown types, not `effect E`.
- `try` is an intrinsic in `nv::control`, next to `throw`, recognized
  by resolved identity. `try(action)` takes a deferred `T throws E`
  and returns `Result<T, E>`, removing those errors from the caller's
  `throws` set. `try { ... }` is the same function with a trailing
  lambda. Do not add user-facing `deferred T` syntax.
- Until `effect E` exists, do not ship `errors_of` /
  `without_errors` in user signatures. Leave later effects
  (suspension, requirements) alone.
- Compound failures from one `try` are still open in
  `docs/errors.md` §6. This stack implements the single-failure case
  the docs already specify.
- `Report<E>` lives in `nv::outcome` and is in the prelude. A public
  function can still say `throws InvalidPort` without writing
  `Report<InvalidPort>`.
- `try_report` is to `Report` what `try` is to the raw error: it
  returns `Result<T, Report<E>>`.
- `throw` also accepts `Report<E>` and preserves provenance instead
  of wrapping again.
- Report methods, in an `impl`: `attach`, `attach_opaque`,
  `change_context` (see `errors-stack-syntax.md` §7 and
  `docs/errors.md` §9).
- Variance and the `T?` shorthand are later.

## Per-item AST

This stack is mostly core-library declarations plus intrinsic
recognition in `infer_body` / `function_effects`. Keep those queries
per-item. Use a clean worktree of `main`, rebased onto 01, 03, 04, and
05. See `00-overview.md`.

## PR stack

### 1. `Option` and `Result` as enums

- **Scope.** Replace the opaque primitives in `outcome.nv` with the
  enums in `errors-stack-syntax.md` §5. Keep prelude exports. Migration
  off `compiler::primitive("option")` / `"result"` should leave
  existing uses (`list.get`, host packages, tests) typing as the same
  names. Construction through `.Some` / `Option::Some` must work.
- **Files.** `crates/nieve_core_lib/nv/src/outcome.nv`,
  `crates/nieve_analysis/src/semantic/types.rs` and
  `crates/nieve_analysis/src/semantic/core.rs` if hooks change,
  tests that mention the primitives.
- **Tests.** Construction and existing `Option`-returning operations
  still type-check. Corpus snapshots update only with a reason.
- **Docs.** A short note in `docs/errors.md` §2.

### 2. Inherent methods

- **Scope.** Add the `impl` blocks and `compiler::intrinsic` hooks.
  Type-check `nickname.unwrap_or("Anonymous")`, `or_throw`, and
  `map(parse_port)` with thrown errors from the transform. Bodies stay
  intrinsic; do not wait on `match`.
- **Files.** `outcome.nv`, intrinsic recognition in analysis
  (`core.rs`, `resolve.rs`, maybe a small new module), prelude
  unchanged unless a method needs a new export (they are methods, so
  they should not).
- **Tests.** The snippets in `errors-stack-syntax.md` §5, including
  qualified `Option::unwrap_or(...)`.
- **Docs.** `docs/errors.md` §2 and §5.

### 3. `try(action)` and `try { }`

- **Scope.** Add `try` to `nv::control`. The argument is deferred
  internally: `try(parse_int(input))` does not evaluate the call by
  writing it, only when `try` runs it. The result is
  `Result<T, E>` and the enclosing function does not throw `E`.
  `try { parse_int(input) }` uses the trailing lambda from 04.
  `try(...).or_throw()` puts the error back.
  Export `try` from the prelude if `docs/errors.md` expects it next
  to `throw` (it should be as easy to use as `throw`).
- **Files.** `crates/nieve_core_lib/nv/src/control.nv`,
  `crates/nieve_core_lib/nv/src/prelude.nv`, effects and resolve.
- **Tests.** `collected`, `parsed_again`, `port_or_zero`, and
  `try { ... }` from the showcase. Inferred `throws` disappears when
  every throwing call is wrapped in `try`.
- **Docs.** `docs/errors.md` §5–§6, `docs/effects.md` (intrinsic
  handlers). Do not document user-facing `deferred T`.

### 4. `Report` and `try_report`

- **Scope.** Declare `Report<E>` in `nv::outcome`, export it from the
  prelude, add `try_report`, the `throw(Report<E>)` overload, and the
  inherent methods. Keep `deferred T` internal.
- **Files.** `outcome.nv`, `control.nv`, `prelude.nv`, analysis
  hooks, maybe a small core-lib module if Report needs one.
- **Tests.** Snippets in `errors-stack-syntax.md` §7: attach /
  change_context chains, `try_report`, throwing a report vs a raw
  error.
- **Docs.** `docs/errors.md` §8–§9.

### 5. End-to-end example and docs pass

- **Scope.** Add the config-loading script against a host package
  from `errors-stack-syntax.md` §8 (or a similarly small example under
  `examples/`). Finish docs. Rewrite any leftover `(Int) -> Int` or
  `|> _.method()` examples in the files you touch (`$$` once 07 has
  landed; until then use method calls).
- **Files.** `examples/` (a new or existing package),
  `docs/errors.md`, `docs/effects.md`, `docs/signatures.md` only to
  mark `deferred T` as internal.
- **Tests.** The example type-checks with `nieve check` / session
  tests. `rumdl check`.
- **Acceptance for the stack.** Showcase §5–§8 work without
  `match`. Checks in `00-overview.md` pass.

## Out of scope

`match`, destructuring, exhaustiveness, declaration variance, `T?`,
`effect E` / `errors_of` as user syntax, user-facing `deferred T`,
`pipe()` / `flow()`, UFCS.

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
