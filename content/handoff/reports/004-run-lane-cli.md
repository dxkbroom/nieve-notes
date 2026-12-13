# Report for 004 Run lane: signature CLIs, subcommands, scripts and entry points

## Result

Done. Five draft PRs in `gh stack` #173 (#168–#172) on `origin/main` (`716afc6`).
Worktree `nieve-runtime/`. After the post-strings rebase, `runtime/05` needed a corpus
re-bless because it extends `meta::doc` targets with `.Parameter`; that bless is
committed on 05 and rebased through 07. Merge gate now passes on every head. No PR was
marked ready or merged. Main checkout `nieve/` was not edited.

## Changes

| Item | Detail |
| :--- | :--- |
| Stack | [#173](https://github.com/dxkbroom/nieve/stack/173): `main` ← `03` ← `04` ← `05` ← `06` ← `07` |
| [#168](https://github.com/dxkbroom/nieve/pull/168) | `runtime/03-signature-spec` @ `45672cd`, base `main`, draft |
| [#169](https://github.com/dxkbroom/nieve/pull/169) | `runtime/04-shebang-complete` @ `dd68a73`, base `03`, draft |
| [#170](https://github.com/dxkbroom/nieve/pull/170) | `runtime/05-arg-types` @ `e055a5f`, base `04`, draft |
| [#171](https://github.com/dxkbroom/nieve/pull/171) | `runtime/06-subcommands` @ `e38582c`, base `05`, draft |
| [#172](https://github.com/dxkbroom/nieve/pull/172) | `runtime/07-entries-and-exits` @ `9e2298a`, base `06`, draft |
| Worktree | `../nieve-runtime/` |
| Restack | Rebased onto `716afc6` earlier; this pass added corpus bless on 05 (`e055a5f`),
  rebased 06–07, force-pushed with lease |

### Per layer

1. **03** — Unlabeled `String` and labeled `Bool`/`String`/`Int` parameters of `main` project to
   usage-spec; argv parse; `--help`; `nieve spec`; argument errors exit 2 with synopsis.
2. **04** — Leading `#!` rewritten to `//` via `ShebangVfs` (no `grammar.js` change); `nieve
   complete`; check also uses the VFS so shebang examples check clean.
3. **05** — Unit enums as choices; `Option`/`Vec`; `#[cli::short]`; `#[meta::doc]` in help;
   bundled `cli` host with `FromArg`; `.Parameter` on `meta::doc` targets; corpus snapshot blessed.
4. **06** — `#[cli::subcommands]` / `args` / `subcommand` / `default` / `flatten` / `global` /
   `command` sugar; exhaustive `match` dispatch.
5. **07** — Exit table (`ExitStatus`, 0/1/2/70/130 reserved); `--json-errors`; `nieve run -e`;
   optional `src/main.nv`; textual `--bin` from `#![project::bin(..)]`; `nieve task` over
   `tasks.nv`.

## Checks

Earlier full pass (2026-12-12 ~20:42–21:52): 03–04 green; 05–07 failed only
`corpus_queries_match_the_recorded_snapshot`.

Fix pass (2026-12-12 ~22:07–22:46): `NIEVE_BLESS=1` on 05, commit `e055a5f`, rebase 06–07
(clean), then sequential gate with `CARGO_BUILD_JOBS=2` and load wait. Logs:
`nieve-runtime/.gate-004-logs/{05r,06r,07r}.log`.

| Head | `fmt` | `clippy -D warnings` | `test --workspace` | rumdl (changed MD) | `nvim:test` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 03 @ `45672cd` | pass | pass | pass | pass (`AGENTS.md`, `docs/run.md`) | skipped (no grammar/queries) |
| 04 @ `dd68a73` | pass | pass | pass | pass (`docs/run.md`) | skipped |
| 05 @ `e055a5f` | pass | pass | pass | pass (`docs/run.md`) | skipped |
| 06 @ `e38582c` | pass | pass | pass | pass (`docs/run.md`) | skipped |
| 07 @ `9e2298a` | pass | pass | pass | pass (`docs/run.md`) | skipped |

## Deviations and decisions

- Shebang handling stayed out of `grammar.js`; VFS rewrite only.
- No dependency on string interpolation beyond what `main` already has after the strings merge.
- `#![project::bin(..)]` is a textual scan of `package.nv`.
- Dynamic completers (`#[cli::complete(...)]`) are not implemented; usage-spec word completion
  covers static candidates only.
- Exit 130 is documented/reserved; SIGINT handling is not wired.
- Corpus bless on 05 only; 06–07 inherited the same snapshot blob via rebase (no further bless).

## Problems and open questions

None. Planner can mark ready and merge bottom-up (#168 → #172).

## Next

Planner reviews and merges stack #173. Run lane continues with task 008 (host ops) after this lands.
