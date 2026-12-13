status: merged
lane: vm
next: stop

# 009 VM lane: chunks and running on the VM

## Goal
Run real Nieve programs on the vendored FuseVM: lower Nieve IR to FuseVM chunks, widen HIR coverage
to what the `examples/run/` programs need, and add `nieve run --vm` with output identical to the tree
interpreter. This is `vm/04-chunks` and `vm/05-run-on-vm` of the ship plan. Take this task after 005
is accepted and its stack has been rebased onto `main` (see 005's review notes).

## Context
- Base: the top of the rebased `vm/03-ir` (or `main` once the planner has merged the stack). Worktree
  `../nieve-vm/`.
- Design: [Nieve IR, stage 3](http://localhost:4317/notes/nieve-ir), [FuseVM](http://localhost:4317/notes/fusevm),
  [nieve run](http://localhost:4317/notes/nieve-run#the-run-lifecycle), decisions D3, D5, D6, D7, D10 in
  [Decisions](http://localhost:4317/notes/decisions). Fork notes: `crates/fusevm/FORK.md`.
- The run command and its examples are on `main` (`src/cli/run.rs`, `examples/run/`, `nieve_session::run`).
  The tree interpreter stays the reference: it is the oracle for every test here.
- Q7: integer arithmetic traps on overflow (a defect). Emit the checks the design calls for (D5).
- Do not touch the grammar or the strings work.

## Scope (one PR per branch, stacked)
1. `vm/04-chunks`: HIR coverage for `match`, `while`, `return`, lambdas and function values,
   records, enums and variants, `Vec` and `String` basics, `try` and typed error edges; IR to FuseVM
   chunks with `FuelCheck` at back-edges and function entry; numeric ops chosen from static types
   (D5); a chunk dump for tests. Constructs not covered fail at lowering with a clear diagnostic,
   never silently.
2. `vm/05-run-on-vm`: `nieve_vm` crate that loads a chunk, runs it with host calls going to the same
   `Host` trait the interpreter uses (synchronous for now), fuel and depth limits mapped to the VM's;
   `nieve run --vm`; a differential test that runs every `examples/run/*.nv` on both engines and
   compares stdout, stderr and exit status; documented list of programs the VM does not run yet.

## Out of scope
- The `Progress` protocol, request ids, snapshots and the chunk cache (`vm/06`, next task). Tasks and
  async. JIT tiers. Changing the tree interpreter's behaviour.

## Checks
- The merge gate. The differential test is part of `cargo test`. Report fuel and speed for `fizzbuzz`
  on both engines as numbers (not a gate).

## Done when
- Two drafts stacked on the VM stack, gate green, and `reports/009-vm-run.md` lists coverage, the
  skipped programs, and the numbers.

## Review notes

Dec 13 (planner): #209 merged early at 3:51 AM (`e9de52d`) so other gates can trust parallel fusevm
runs. #210 and #211 merged at 4:49 AM as `4f87ee7`. Planner fixes on top: string literals are
decoded in HIR (escapes printed raw on the VM before), `Int.min / -1` and `%` fail with an overflow
instead of panicking (new differential test), and `run --vm` runs the host-op preflight. Differential
SKIP gained `fs_roundtrip`, `process_run` and `term_permissions` (enum values passed to or returned
from host calls are not converted on the VM yet; they print as `["File"]`), and `time_random`
(prints the wall clock). Converting RunValue variants on the VM belongs in vm/06.
