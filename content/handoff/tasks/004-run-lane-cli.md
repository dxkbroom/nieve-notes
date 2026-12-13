status: merged
lane: run
next: continue

# 004 Run lane: signature CLIs, subcommands, scripts and entry points

## Goal
`nieve run` turns an entry point's signature into a real CLI through usage-spec, with subcommand
enums in one file, script shebangs, completion, the entry-point table and the exit-code table. This
is the usage-spec work for main entry points and scripts.

## Context
- Base: `runtime/02-embed-editor` (#158), which sits on #153. Restack onto `main` once the planner
  merges them. New worktree `../nieve-runtime/`.
- Design: [nieve run](http://localhost:4317/notes/nieve-run) (Signature to spec, Subcommands, Usage-spec
  is a projection, Entry points, Exit codes and errors, The MVP slice), [usage-spec
  research](http://localhost:4317/notes/usage-spec), decision D17 and D19 in
  [Decisions](http://localhost:4317/notes/decisions).
- `usage-rs` 7.3 is already a dependency of the `nieve` binary; use its spec model, parser and
  complete-word engine rather than writing a parser.
- Stub `cli` host package and checked example scripts from the design work:
  `../../archive/runtime-kb-checks/host/cli/api.nv` and `../../archive/runtime-kb-checks/scripts/`. They are a starting
  point for the bundled `cli` package, not a spec.
- The strings stack is not on `main` yet. Don't depend on string interpolation or `Display`.

## Scope (one PR per branch, stacked in this order)
1. `runtime/03-signature-spec`: unlabeled `String` and labeled `Bool`/`String`/`Int` parameters of
   `main` projected to a usage spec; argv parsed with usage's parser into typed values; `--help`;
   `nieve spec <file>` printing the KDL; argument errors exit 2 with the synopsis.
2. `runtime/04-shebang-complete`: a `#!` first line is accepted; `nieve complete` for scripts.
   Prefer handling the shebang without changing `grammar.js` (strings is still changing the grammar
   and the generated parser); if a grammar change is unavoidable, keep it to one small commit and say
   so in the report.
3. `runtime/05-arg-types`: enums as choices, `Option` and `Vec` parameters, `#[cli::short]`,
   `#[meta::doc]` text in help; a `FromArg` trait in the bundled `cli` package.
4. `runtime/06-subcommands`: `#[cli::subcommands]` enums with `#[cli::args]` structs, inline fields
   or nothing; `#[cli::subcommand]` nesting (`Option<E>` optional, bare `E` required);
   `#[cli::default]`; `#[cli::flatten]` and `#[cli::global]`; `#[cli::command]` functions as flat
   sugar; dispatch is an ordinary exhaustive `match`; dynamic completers.
5. `runtime/07-entries-and-exits`: the exit-code table (an `ExitStatus` trait, 0/1/2/70/130; 77 and
   69 are reserved for `host/07`), `--json-errors`, `nieve run -e '<expr>'`, package binaries from
   `#![project::bin(..)]`, the default `src/main.nv`, and `nieve task <name>` over `tasks.nv`.
- Every PR adds examples under `examples/run/`, CLI tests in `tests/cli.rs`, and updates
  `nieve.usage.kdl`, the man page and `docs/` for what it adds.

## Out of scope
- Grants, `--allow-*` flags and the trust store (`host/07`). The chunk cache (`vm/06`). Host
  operations beyond what #153 has (`host/01` onward, a later task). Anything shell.

## Checks
- The merge gate on every head, `rumdl check` on changed Markdown, `mise run nvim:test` if queries or
  the grammar change.

## Done when
- The five PRs are drafts in one `gh stack` on top of #158 (or `main`), the gate passes on each, and
  `reports/004-run-lane-cli.md` lists them with results. Report after each PR is pushed if that is
  convenient; the planner may merge the bottom ones early.

## Review notes

Dec 10: `main` is now `1f3d201` and contains #153 and #158. Rebase `runtime/03-signature-spec` and the
rest of this stack onto `origin/main` (drop the merged commits), force-push with lease, and set the
base of the bottom PR to `main`. The strings stack is still not on `main`.

Dec 10: `main` is now `a751f54` (adds `nieve_config` and the `schema` command; `src/cli.rs` already has both `run` and `schema`).

Dec 10 (planner): `main` is now `4d6db18` (`test/01` added a `test` subcommand and regenerated the corpus snapshot). A trial merge of `runtime/07` conflicts in `src/cli.rs`, `nieve.usage.kdl`, `man/man1/nieve.1` and `crates/nieve_session/src/snapshots/corpus.txt`. Keep both sides in the first three; regenerate the corpus snapshot (bless) instead of merging it by hand, and `mise run render` for usage and man. Rebase the whole stack #168 to #172 before reporting, and say so in the report. I did not gate #168 to #172: no report yet.

Dec 10 (planner, review of the report): the work and the report are good, and the layering matches the design. One thing blocks the merge: the stack is based on `a751f54`, and `main` is now `4d6db18` (`test/01` merged). Trial merges conflict in `src/cli.rs` and `man/man1/nieve.1` at `runtime/03`, and also in `nieve.usage.kdl` and `crates/nieve_session/src/snapshots/corpus.txt` at `runtime/07`. Please rebase #168 to #172 onto `origin/main`: keep both sides in `src/cli.rs` (`test` and `run` and `schema`), regenerate man, usage and the corpus snapshot with `mise run render` and the snapshot bless instead of hand-merging, rerun the gate on each head, force-push with lease and say in the report that it was rebased. I will gate and merge bottom-up right after. To avoid chasing a moving `main`, the planner will not merge anything else into `main` until this stack lands, except the strings stack, which is already based on `4d6db18` (if it lands first, you re-bless the corpus snapshot once more). Then continue with 008.

Dec 10 (planner, 1:50 PM): `main` is now `716afc6` (strings stack merged: `3de66cf` to `716afc6`). Rebase onto it. Expect conflicts in `crates/nieve_session/src/snapshots/corpus.txt` (re-bless), `nieve.usage.kdl`, man and `src/cli.rs` besides the earlier ones; regenerate rather than hand-merge. Rerun the gate on each head after the rebase.

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
