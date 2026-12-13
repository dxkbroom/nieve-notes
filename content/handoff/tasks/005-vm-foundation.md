status: merged
lane: vm
next: stop

# 005 VM lane: FuseVM fork, HIR and Nieve IR

## Goal
Start the real runtime. Nieve has no VM yet: #153 runs on the compile-time tree evaluator. Async
(tasks as saved FuseVM stacks), streaming host operations and the chunk cache all need the VM, so
this lane runs beside everything else from now on.

## Context
- Base: `origin/main`. New worktree `../nieve-vm/`.
- Design: [FuseVM](http://localhost:4317/notes/fusevm), [Nieve IR](http://localhost:4317/notes/nieve-ir)
  (Proposal: three lowering stages), [Async, How it runs](http://localhost:4317/notes/async-concurrency#how-it-runs),
  decisions D1, D2, D5, D6, D7, D14 in [Decisions](http://localhost:4317/notes/decisions).
- Decision: the fork is vendored as the workspace crate `crates/fusevm` from FuseVM 0.26.7, with its
  licence file and a short `FORK.md` saying what changed from upstream.
- Ship plan (the vm stack and its later PRs): http://localhost:4317/notes/ship-plan.

## Scope (one PR per branch, stacked)
1. `vm/01-fusevm-fork`: vendor FuseVM 0.26.7 as `crates/fusevm` so it builds and its own tests pass in
   the workspace; add the fuel op (a back-edge fuel check the JIT can see) with tests. Check the
   licence allows vendoring; if it does not, stop and ask in `QUESTIONS.md`.
2. `vm/02-hir`: stage 1, checked bodies to an owned HIR in a new `nieve_ir` crate, built from the
   semantic database through per-item queries (no package-wide index). Snapshot tests over a few
   `examples/run/` programs.
3. `vm/03-ir`: stage 2, HIR to Nieve IR (blocks, typed values, error edges, closures as records),
   with a textual dump for tests.

## Out of scope
- Lowering to chunks, running on the VM, the `Progress` protocol (`vm/04` to `vm/06`, the next
  task). Any change to the tree evaluator, the grammar or the core library.

## Checks
- The merge gate on every head. Report the 8,000-function benchmark only if a PR touches the
  checker or resolver.

## Done when
- Three drafts in one `gh stack` on `main`, gate green on each, and `reports/005-vm-foundation.md`
  says what the HIR and IR cover and what they do not yet.

## Review notes

Dec 10 (planner): the report and the code skim well (MIT licence file and `FORK.md` in tree, fuel op
with tests, per-item HIR queries, no personal names, gate green on each head). One problem: the stack
is based on `142b3eb` and `main` is now `a751f54` (run MVP and `nieve_config` merged). A trial merge
conflicts in `Cargo.toml` and `Cargo.lock` (workspace members and dependencies: keep `nieve_config`
and `nieve_ir` and `fusevm`) and in `examples/run/hello.nv` (add/add: `main` has the real run example).
Please rebase #162, #163 and #164 onto `origin/main`. Keep `main`'s `examples/run/` untouched and move
your three snapshot programs to `examples/ir/` (`hello`, `double`, `branch`), updating the snapshot tests.
Regenerate `Cargo.lock`, rerun the gate on the top head, force-push with lease, and update the
report. No other changes. The planner then merges the stack bottom-up. Task 009 follows.

Dec 10 (planner, second note): still not rebased; `main` is now `4d6db18`. Conflicts now also include `crates/nieve_session/src/snapshots/corpus.txt` (regenerate it, do not hand-merge) besides `Cargo.toml`, `Cargo.lock` and `examples/run/hello.nv`. The rest of the note above stands.

Dec 10 (planner, 1:50 PM): `main` is now `716afc6` (strings stack merged: `3de66cf` to `716afc6`). Rebase onto it. Expect conflicts in `crates/nieve_session/src/snapshots/corpus.txt` (re-bless), `nieve.usage.kdl`, man and `src/cli.rs` besides the earlier ones; regenerate rather than hand-merge. Rerun the gate on each head after the rebase.

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
