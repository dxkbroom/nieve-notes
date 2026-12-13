# Report for 012 Requirements lane: `req/01` to `req/04`

## Result

Done. Four draft PRs in gh stack
[#192](https://github.com/dxkbroom/nieve/stack/192) on trunk base `716afc6`
(strings) in worktree `nieve-req/`. Mandatory requirements are implemented:
syntax, declarations, inference, and `provide` / `satisfy`. Merge gate green
on each head with real exit codes (no `cargo | tee | rg`). Tip also passed
`nvim:test`, `site:build`, and `rumdl` on changed reference pages.

## Changes

Stack #192 (drafts #188–#191), tips:

| Branch | Tip | PR |
| --- | --- | --- |
| `req/01-syntax` | `4bbaec3` | [#188](https://github.com/dxkbroom/nieve/pull/188) |
| `req/02-declarations` | `8d00cb3` | [#189](https://github.com/dxkbroom/nieve/pull/189) |
| `req/03-inference` | `4b7a067` | [#190](https://github.com/dxkbroom/nieve/pull/190) |
| `req/04-provide` | `0f02ea8` | [#191](https://github.com/dxkbroom/nieve/pull/191) |

Delivered:

- Grammar / AST for `requirement` declarations and `requires` clauses; Neovim
  queries; parse examples under `examples/syntax/` and
  `examples/requirements/`.
- Requirement items, `requirements:` import selector, `RequirementRef<V>`,
  go-to-definition / references, `nv::requirement::*` diagnostic codes,
  blessed `docs/reference/diagnostics.md` and corpus after embedding
  `requirement.nv`.
- Zero-arg `name()` lookups, requirement sets in `EffectSet`, SCC inference
  via `function_effects`, explicit clause coverage diagnostics, hover /
  declaration surfaces showing `requires`.
- `provide` / `provide_one`, `satisfy`, `unused_provide`, function-type
  `requires`, effect-polymorphic callbacks carrying requirements.

Notable fixes:

- Granular salsa `requirement_reference(package, file, name)` so body
  inference does not depend on whole `package_scope` (fixes
  `appending_an_unrelated_function_only_checks_its_body`).
- Contract checks only when an explicit `requires` ceiling is written; early
  return through `effect_ceiling` in `function_effects` / `callback_effects`.
- Syntax example `requires_clause.nv` declares and uses the named
  requirements so it stays check-clean under inference.

## Checks

`CARGO_BUILD_JOBS=2`; waited when loadavg1 > 16. Logs under
`/tmp/nieve-req-gates/` (local, not committed).

| Branch | fmt | clippy `-D warnings` | `cargo test --workspace` | other |
| --- | --- | --- | --- | --- |
| `req/01-syntax` @ `4bbaec3` | pass | pass | pass (`01-test2`) | `nvim:test`, `site:build`, rumdl pass |
| `req/02-declarations` @ `8d00cb3` | pass | pass | pass (`02-test2`) | rumdl pass; diagnostics / corpus bless |
| `req/03-inference` @ `4b7a067` | pass | pass | pass (`03-test2`) | scope incremental test pass |
| `req/04-provide` @ `0f02ea8` | pass | pass | pass (`04-test4`; 479 passed, 0 failed, 4 ignored) | `nvim:test`, `site:build`, rumdl on changed reference MD |

`mise run render` not run (no CLI usage/man surface change).
8,000-function bench not re-run here; invalidation fix restores the
unrelated-append scope expectation.

## Deviations and decisions

- Stack trunk base remains `716afc6` (post-strings). Current `origin/main` is
  ahead (runtime / VM merges through `4221825`). Not rebased onto latest main
  in this worker pass; planner may want a trunk rebase before merge.
- `lib/01` trait-default grammar has not landed on main; `req/01` keeps
  `requires` before constraints with `;` terminator (per QUESTIONS.md note).
  Whoever lands second still merges both shapes.
- Out of scope left alone: `req/05+`, optional requirements, `Context<R>`.

## Problems and open questions

- Trunk rebase onto current main (and any concurrent `lib/01` grammar merge)
  is still for the planner / a follow-up restack.
- Duplicate commit message on `req/04` tip (`0f02ea8`) is corpus-only after
  rebasing the invalidation fix onto `req/03`; code change lives on `67dd420`.

## Next

Planner marks drafts ready and merges stack #192 (`#188`–`#191`). Task says
`next: stop`; do not start `req/05+`.
