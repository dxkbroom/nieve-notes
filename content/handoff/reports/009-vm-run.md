# Report for 009 VM lane: chunks and running on the VM

## Result
Done. Stacked three drafts on `origin/main` `a5a4711` in `nieve-vm/`: fusevm
PoisonError hardening (`vm/00`), HIR/IR→FuseVM chunks (`vm/04`), and
`nieve run --vm` with differential coverage (`vm/05`). Merge gate (fmt, clippy,
`cargo test --workspace`) passed on each head with real exits. No grammar or
strings changes; `nieve/` untouched.

## Changes
Worktree: `nieve-vm/`\
Stack: (main `a5a4711`) <- `vm/00-fusevm-poison-fix` <- `vm/04-chunks` <- `vm/05-run-on-vm`

| Branch | Tip | Summary |
| :--- | :--- | :--- |
| `vm/00-fusevm-poison-fix` | `67455e0` | Recover fusevm pin-test lock poison; reset `PIPELINE_BEGIN_CALLS`. |
| `vm/04-chunks` | `7d75bd2` | Widen HIR/IR; lower IR to FuseVM chunks (`FuelCheck`, typed numeric ops). |
| `vm/05-run-on-vm` | `28734d7` | `nieve_vm` runner, `nieve run --vm`, differential vs tree interpreter. |

| PR | Branch | URL |
| :--- | :--- | :--- |
| #209 (draft) | `vm/00-fusevm-poison-fix` | https://github.com/dxkbroom/nieve/pull/209 |
| #210 (draft) | `vm/04-chunks` | https://github.com/dxkbroom/nieve/pull/210 |
| #211 (draft) | `vm/05-run-on-vm` | https://github.com/dxkbroom/nieve/pull/211 |

Stack: https://github.com/dxkbroom/nieve/stack/212

### `vm/00` — fusevm flake
`v0_12_2_apis::request_halt_after_pipeline_begin_before_subshell_end_host` could
fail and poison a shared mutex, cascading ~1400 `PoisonError`s under parallel
jobs. Fix: `pin_lock()` uses `lock().unwrap_or_else(PoisonError::into_inner)`,
and the test resets `PIPELINE_BEGIN_CALLS` before running.

### `vm/04` — chunks / HIR coverage
- HIR: `match`, `while`, `return`, lambdas/function values, records, variants,
  list/`Vec` literals, `try`, typed error-edge call slots.
- IR→chunk (`nieve_vm::chunk`): locals as frame slots; user fns as `sub_entries`;
  `Op::FuelCheck` at function entry and loop back-edges; integer ops from static
  types (D5) including `NV_INT_DIV` / `NV_INT_REM` / checked add; host calls as
  `ExtendedWide` descriptors. Unsupported constructs return `ChunkLowerError`
  (never silent).
- Chunk dump snapshots for tests.

### `vm/05` — run on VM
- `nieve_vm::run` loads a chunk; host parks via `request_halt` + sync answer (D3);
  fuel/depth mapped to FuseVM.
- Session `run_vm` + CLI `nieve run --vm`.
- Differential test over every `examples/run/*.nv` (tree = oracle).

### Differential coverage
Ran **4** / skipped **10** of 14 programs under `examples/run/`:

| Ran | Notes |
| :--- | :--- |
| `hello.nv` | |
| `fizzbuzz.nv` | also timed separately |
| `exit_status.nv` | |
| `divide_by_zero.nv` | |

| Skipped | Reason |
| :--- | :--- |
| `unsupported_lambda.nv` | lambdas not executable on either engine yet |
| `shapes.nv` | match + for + inherent methods need more chunk coverage |
| `greet.nv` | for-over-List + env host |
| `integer_overflow.nv` | match on Option from checked_add needs variant tags E2E |
| `tool.nv` | CLI subcommand enum match |
| `deploy.nv` | CLI enum/Option/Vec binding is tree-side |
| `nested.nv` | CLI nesting; no runnable main for VM |
| `tasks_cmds.nv` | `cli::command` sugar; empty main |
| `echo.nv` | default args at call site not filled by HIR yet |
| `shebang_echo.nv` | same default/positional path as echo |

### fizzbuzz fuel / speed
From `cargo test -p nieve_vm --test differential fizzbuzz_fuel_and_speed -- --nocapture`
on tip `28734d7` (debug binary; not a gate):

- tree: **269.122 ms**
- vm: **266.961 ms**
- status: **0**
- `fuel_limit`: **100000000** (`RunLimits::default().fuel`)

## Checks
Logs in `nieve-vm/_gate-009/logs/`. `CARGO_BUILD_JOBS=2`, `cargo test -j 2`.

| Check | vm/00 `67455e0` | vm/04 `7d75bd2` | vm/05 `28734d7` |
| :--- | :--- | :--- | :--- |
| `cargo fmt --check` | pass (exit 0) | pass (exit 0) | pass (exit 0) |
| `cargo clippy --workspace --all-targets -- -D warnings` | pass (exit 0) | pass (exit 0) | pass (exit 0) |
| `cargo test --workspace` | pass (7946 / 0 / 4; exit 0) | pass (7951 / 0 / 4; exit 0) | pass (7953 / 0 / 4; exit 0) |

Counts are summed `test result:` lines from each workspace log. Bench not run
(analysis hot path not the gate target here).

## Deviations and decisions
- Planner follow-up poison fix is its own bottom stack PR (`vm/00`) ahead of
  `vm/04`/`vm/05`, as requested.
- Integer `/` and `%` use Nieve extension ops (`NV_INT_DIV` / `NV_INT_REM`)
  because FuseVM `Op::Div` is float.
- Differential intentionally skips CLI-heavy and incomplete-lowering programs
  rather than forcing partial agreement; list lives in
  `crates/nieve_vm/tests/differential.rs` (`SKIP`).

## Problems and open questions
- None blocking. Progress protocol / chunk cache (`vm/06`) still next.
- Lambdas lower into HIR/IR metadata but do not emit callable `sub_entries` yet;
  both engines refuse execution for `unsupported_lambda.nv`.

## Next
Planner merges stack #212 bottom-up. Task 009 stops (`next: stop`).
