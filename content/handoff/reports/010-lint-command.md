# Report for 010 Tools lane: nieve lint with bundled Rust rules

## Result
Done. Draft stack PR https://github.com/dxkbroom/nieve/pull/178 (`lint/02-command` on
`main` `716afc6`) in worktree `../nieve-tools/`. Head `0f66b01`. Merge gate green. Status:
draft only; not marked ready.

## Changes
- Branch / stack: `lint/02-command` via `gh stack init --base main` then
  `gh stack submit --auto --remote origin` → draft PR #178.
- `crates/nieve_lint`: rule trait (tier, category, default level, fix kind), registry with
  config precedence (rules → categories → recommended → default; overrides via
  `Configuration::merged_for`; attributes applied after rule reports), runner that merges
  checker diagnostics with rule findings.
- `nieve lint [paths] [--only] [--skip] [--tier] [--format text|json] [--host]`.
- Bundled file-tier rules and codes in `nv::lang::diagnostics::lint`:

  | Rule | Default | Notes |
  | --- | --- | --- |
  | `unused_import` | warn | Callable/attribute import members only |
  | `unused_binding` | warn | Locals; `_` prefix ignored |
  | `unused_parameter` | warn | Parameters; `_` prefix ignored |
  | `allow_without_effect` | warn | Uses pre-attribute checker diagnostics |
  | `long_function` | off (pedantic) | Option `max_statements` (default 50) |
  | `public_requires_explicit` | off (pedantic) | Declared; reports nothing until `req/03` |

- Analysis hooks: `import_members`, unused-name queries on `SemanticModel`,
  `file_diagnostics_before_lints`, `allows_without_effect`, session
  `diagnostics_before_lints`.
- Config: `nv::config::unknown_rule` with key spans for unknown rule names.
- Examples under `examples/lint/`, CLI test `lint_reports_bundled_rules_and_json`, reference
  and man/usage updates, corpus bless for new bundled `lint.nv`.

## Checks
| Check | Result |
| --- | --- |
| `cargo fmt --all -- --check` | pass |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | pass |
| `cargo test --workspace --locked` | pass (471 passed, 0 failed, 4 ignored) |
| `rumdl check` on changed Markdown | pass |
| `mise run render` | pass (usage, man, completions, schema) |

First full workspace run failed on a stale empty `examples/packages/demo/` directory left by
another lane (graph test) and on the corpus snapshot after adding `lint.nv`. Removed/absent
demo on retry; corpus blessed with `NIEVE_BLESS=1` and reviewed (new `lint.nv` section plus
reference-list updates for `meta::doc` sites). Second full workspace run: EXIT 0.

## Deviations and decisions
- Did not add `nieve lint` to `mise run lint`: `nieve lint .` at the Rust repo root finds no
  Nieve package sources (exit 0, empty), so the step would be a no-op.
- `unused_import` skips operation imports for now: call sites resolve to overloads, not the
  operation identity recorded at import (called out in the model docs).
- `redundant_string_prefix` skipped (strings-related; task said wait).
- No syntax-tier or project-tier rules in this batch.
- `long_function` defaults to off/pedantic rather than warn; enable via config or `--only`.

## Problems and open questions
None blocking. `public_requires_explicit` stays silent until requirements surface in the model
(`req/03`).

## Next
`lint/03` (fixes / `--write`). Formatter lane task 015 can start after this merges.
