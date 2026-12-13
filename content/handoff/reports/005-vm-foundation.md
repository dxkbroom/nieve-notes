# Report for 005 VM lane: FuseVM fork, HIR and Nieve IR

## Result
Done. Stack rebased onto `origin/main` `716afc6`, snapshot programs moved to
`examples/ir/`, and the merge gate is green on each head after a full re-run
(prior gate attempt died with SIGTERM / exit 143). Three draft PRs remain in gh
stack #165. Chunks, VM execution and Progress are still out of scope.

## Changes
Stack: (main `716afc6`) <- `vm/01-fusevm-fork` <- `vm/02-hir` <- `vm/03-ir`  
Worktree: `nieve-vm/`  
Heads (local == remote):

| Branch | Tip |
| :--- | :--- |
| `vm/01-fusevm-fork` | `54e288c` Vendor FuseVM 0.26.7 with a first-class fuel check. |
| `vm/02-hir` | `9e7a675` Satisfy clippy on HIR snapshot loading. |
| `vm/03-ir` | `ac09e7e` Point IR snapshot tests at examples/ir. |

| PR | Branch | URL |
| :--- | :--- | :--- |
| #162 (draft) | `vm/01-fusevm-fork` | https://github.com/dxkbroom/nieve/pull/162 |
| #163 (draft) | `vm/02-hir` | https://github.com/dxkbroom/nieve/pull/163 |
| #164 (draft) | `vm/03-ir` | https://github.com/dxkbroom/nieve/pull/164 |

Stack: https://github.com/dxkbroom/nieve/stack/165

Rebase review notes addressed: kept `main`'s `examples/run/` untouched; HIR/IR
snapshot programs live under `examples/ir/{hello,double,branch}.nv`.

### What HIR does
- Owned tree in `nieve_ir::hir` built by `nieve_analysis::db::function_hir` (per `FunctionId`, no
  package-wide index).
- Covers literals, locals, blocks, `if`, binds/assigns, `for` (kept as a statement), fields, and
  calls. Pipelines with a call stage are desugared by prepending the left value.
- Call targets prefer `ResolvedCall` signatures; ordinary same-file calls fall back to `fn <name>`
  because the checker only fills `calls` for generics/defaults/constructors/etc.

### What HIR does not yet
- Match, lambdas, partial application, compose, collections, records/variants as first-class nodes.
- Full effect sets on every call (only what appears in the signature string today).
- Stable declaration identities beyond signature/`fn name` strings (no exported `BodyKey`).
- Package- or file-level HIR assembly for anything other than tests.

### What IR does
- `nieve_ir::ir::lower_function` turns one HIR body into blocks with temps, moves, calls, branches,
  jumps and returns.
- Throwing signatures get ok/err edge slots; closures are represented as `Record` ops (not yet
  emitted from HIR).
- `dump_ir` / HIR snapshots for `examples/ir/{hello,double,branch}.nv` (3+3 snapshot tests).

### What IR does not yet
- FuseVM chunk lowering, fuel insertion at back-edges, host-call park ops.
- Full `for` / iterator lowering (emits `unsupported` and still walks the body).
- Typed locals beyond a placeholder `any` on join params; dictionary-passing / monomorphization.
- Running on the VM or the Progress protocol.

### FuseVM fork
- MIT licence allows vendoring; `LICENSE` and `FORK.md` are in-tree.
- `Op::FuelCheck` + `VM::{set_fuel,fuel,take_budget}`; unlimited by default so upstream tests stay
  green. Tracing aborts on `FuelCheck` until native fuel lowering exists.

## Checks
Gate re-run Dec 12 evening after reboot (quiet machine). Logs in
`nieve-vm/_gate-005/logs/`. `CARGO_BUILD_JOBS=2`, `cargo test -j 2`; waited when
loadavg1 > 16.

On each head (`vm/01` `54e288c`, `vm/02` `9e7a675`, `vm/03` `ac09e7e`):

| Check | vm/01 | vm/02 | vm/03 |
| :--- | :--- | :--- | :--- |
| `cargo fmt --check` | pass | pass | pass |
| `cargo clippy --workspace --all-targets -- -D warnings` | pass | pass | pass |
| `cargo test --workspace` | pass (7922 passed; 0 failed; 4 ignored) | pass (7925 passed; 0 failed; 4 ignored) | pass (7928 passed; 0 failed; 4 ignored) |

Notes on vm/03: first `cargo test --workspace` hit a one-off flake in
`-p fusevm --test v0_12_2_apis` (1469 failures under memory pressure; same binary
passes on vm/01 and vm/02). Immediate re-run of that test alone: 5747 passed.
Full workspace retest (`vm03-test2.log`): EXIT 0, 7928 / 0 / 4. HIR and IR
snapshot suites: 3 passed each.

Bench not run (checker/resolver hot path not changed for gate purposes; HIR is a new consumer).

## Deviations and decisions
- Snapshot corpus moved from `examples/run/` to `examples/ir/` per planner review notes.
- Vendored fusevm silences workspace `-D warnings` rustc/clippy noise via crate `[lints]` so
  upstream style is not rewritten.
- Same-file call signatures in HIR often show as `fn <name>` until `ResolvedCall` coverage widens.

## Problems and open questions
- None blocking. Native JIT lowering of `FuelCheck` is deferred (noted in `FORK.md`).
- Fusevm `v0_12_2_apis` can flake under heavy RAM pressure; treat a lone failure there as
  environmental unless it reproduces on a quiet machine.

## Next
Planner merges the stack bottom-up. Task 009 (`vm/04`–`vm/05`) follows.
