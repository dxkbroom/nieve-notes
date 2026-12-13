# Report for 011 Test lane: the runner (`test/02`), without `Eq` and `Debug`

## Result
Done. `nieve test` runs discovered tests with `assert` / `check` / `fail` /
`expect_throws`, filters (`-t`, `--exact`, `file:line`), the default text
reporter, and exit codes 0 / 1 / 2 / 70. Draft PR opened; merge gate green.

## Changes
- Worktree: `../nieve-test/`, branch `test/02-runner` (gh stack on `main`).
- Commit: `6ef008b` — Run discovered tests with assert, check, fail, and
  expect_throws.
- Remote: `origin/test/02-runner` at `6ef008b` (base `origin/main` `716afc6`).
- Draft PR: [#177](https://github.com/dxkbroom/nieve/pull/177)
  (`main` ← `test/02-runner`).

Delivered:
- Bundled `nv::test` assertion intrinsics: `assert`, `check`, `fail`,
  `expect_throws` (typed thrown value); soft `check` failures fail the test at
  the end.
- Tree-evaluator support: keep in-place call effects for lowering
  `expect_throws` bodies; map assertion spans to file coordinates; treat fuel /
  depth / value limits as that test failing.
- `nieve test` runner: one execution per selected test, continue after
  failures; `-t` / `--exact` / path and `file:line` filters; default reporter
  (name, status, duration, summary); exit 0 pass, 1 failures / no tests, 2
  usage / cancel, 70 reserved on the CLI declaration.
- Examples under `examples/test/` (including `assertions.nv`); CLI coverage;
  reference page; usage/man regenerated; corpus snapshot blessed.

## Checks
| Check | Result |
| --- | --- |
| `cargo fmt --all -- --check` | pass |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | pass |
| `cargo test --workspace --locked` | pass (469 passed, 0 failed, 4 ignored) |
| `rumdl check docs/reference/syntax/test.md` | pass |
| Smoke: `nieve test examples/test/assertions.nv` | pass (7 passed) |
| Smoke: `nieve test examples/test -t parses_a_port` | pass |

Gate logs: `../nieve-test/_gate-011-logs/` (local, not committed).
`CARGO_BUILD_JOBS=2`; waited when loadavg1 > 16.

## Deviations and decisions
- Kept `#![test::companion(module)]` (planner answer to 007); no rename.
- No edits to `src/cli/run.rs`; reused `Snapshot::run` / session run API.
  Assertion failures surface as `RunError::Assertion` from `nieve_analysis::db::run`.
- Reporter is Vitest-ish symbols and a flat summary, not the full per-file tree
  from the design doc (`test/03`).
- `assert_eq` / `assert_ne` / operand rendering left for task 016 (`test/02b`).

## Problems and open questions
None blocking. Timeouts / retries / fixtures / parallelism remain later tasks.

## Next
Planner marks #177 ready and merges. Lane continues with 016 (`test/02b`) after
this lands (or when the planner flips it).
