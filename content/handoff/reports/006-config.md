# 006 Tools lane: nieve.jsonc and schema

## Result
Draft PR: https://github.com/dxkbroom/nieve/pull/161  
Branch: `lint/01-config` (gh stack on `main`) in worktree `../nieve-tools/`.  
Status: draft only; not marked ready or merged.  
Head: `b9d83aa` (rebased onto `origin/main` `1f3d201`).

## Delivered
- `crates/nieve_config`: JSONC parse (comments + trailing commas; no JSON5 extras) with key/value spans; walk-up discovery (`nieve.jsonc` over `nieve.json`); user file + parent merge; `extends`; deep merge; `Configuration::merged_for` / `apply_overrides`; typed sections including `lint.plugins` (Q9) and open rule maps (Q8 `public_requires_explicit` as a normal rule name, off when set).
- `nieve schema config`, `mise` task `render:schema` → `schema/nieve.schema.json`, root `nieve.jsonc` with `$schema`, usage/man regenerated.
- Config errors use codes `nv::config::{parse,unknown_key,type_error,io,duplicate}` with file + span.

## Rebase (changes-requested)
- Fetched and rebased `lint/01-config` onto `origin/main` (`1f3d201`).
- Resolved the sole conflict in `src/cli.rs` by keeping both `run` and `schema` (`mod`, `use`, `Commands` variant, and dispatch arms).
- Ran `mise run render` and `mise run render:schema`; generated `nieve.usage.kdl`, man page, completions, and `schema/` already matched the rebased tree (no further commit).
- Force-pushed with `--force-with-lease` (`420ef39` → `b9d83aa`).

## Gate
| Check | Result |
| --- | --- |
| `cargo test --workspace --locked` | pass |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | pass |
| `cargo fmt --all -- --check` | pass |
| `rumdl check` on changed Markdown | N/A (no Markdown in the PR) |

## Blockers
None.
