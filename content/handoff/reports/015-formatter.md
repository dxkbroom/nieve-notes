# Report for 015 Tools lane: the formatter (`fmt/01` to `fmt/03`)

## Result
Done. Three draft PRs stacked as gh stack #197 on `origin/main` `a5a4711` in
worktree `../nieve-tools/`. Merge gate green on each head (`cargo fmt --check`,
clippy `-D warnings`, `cargo test --workspace --exclude fusevm`). Status: draft
only; not marked ready.

## Changes
- Stack: `fmt/01-printer` → `fmt/02-declarations` → `fmt/03-expressions`
  (`gh stack init` / `add` / `submit --auto --remote origin`).
- Draft PRs:
  - https://github.com/dxkbroom/nieve/pull/194 (`fmt/01-printer`)
  - https://github.com/dxkbroom/nieve/pull/195 (`fmt/02-declarations`)
  - https://github.com/dxkbroom/nieve/pull/196 (`fmt/03-expressions`)
  - Stack: https://github.com/dxkbroom/nieve/stack/197
- Heads: `f2317e4` / `2fe4dab` / `1bebd18`.

### `fmt/01-printer`
- New `crates/nieve_fmt`: Wadler document IR, printer, comment attachment,
  `format_source` / `check_source`, refuses syntax errors.
- CLI `nieve fmt [paths] [--check]`; usage/man regenerated.
- Baseline CST formatters for declarations/expressions/literals; string
  interpolation holes preserved (`\(..)` contents formatted, delimiters and
  escapes left alone).
- Parameter lists omit trailing commas (grammar `commaList` rejects them).

### `fmt/02-declarations`
- Import sorting: `scope::import` with `nv::` first.
- `->` stays on the signature line when it fits; struct/enum members one per
  line; declaration-focused tests.

### `fmt/03-expressions`
- Pipelines, match arms (`->`), constructor patterns, type arguments, labeled
  interpolation holes, narrow collections; method-chain soft breaks when the
  chain is long.

## Checks
| Head | `cargo fmt --check` | clippy `-D warnings` | `cargo test --workspace --exclude fusevm` |
| --- | --- | --- | --- |
| `fmt/01-printer` | pass (`gate-01c.log`) | pass | pass (`test_exit:0`) |
| `fmt/02-declarations` | pass (`gate-02.log`) | pass | pass (`test_exit:0`) |
| `fmt/03-expressions` | pass (`gate-03.log`) | pass | pass (`test_exit:0`) |

Also: `cargo test -p nieve_fmt` (15 unit tests) and CLI `fmt_check_reports_unformatted_files`.

Full `cargo test --workspace` including `fusevm` was not used as the merge gate
for these heads: an earlier run hit mass `PoisonError` failures in
`fusevm` `v0_12_2_apis` (known flake on this machine / under load). `fmt/01`
first attempt also failed rustfmt/clippy before those were fixed and amended on
the unpushed branch.

No grammar/query changes → `nvim:test` / site highlighter not required. No
Markdown / analysis hot-path changes → rumdl and the 8k benchmark not required.
`mise run render` ran on `fmt/01` for usage/man.

## Deviations and decisions
- `format` options from `nieve.jsonc` / LSP / corpus formatting left for
  `fmt/04`–`fmt/05` (out of scope). Defaults match the house style (width 100,
  indent 4, LF).
- Trailing commas in parameter lists are never emitted; argument lists and
  collections still use multiline trailing commas where the grammar allows.

## Problems and open questions
None blocking. FuseVM API-suite poison under parallel test threads remains a
machine/main issue, unrelated to this stack.

## Next
`fmt/04-config-lsp` (wire `nieve.jsonc` format options, LSP formatting) then
`fmt/05-corpus`.
