# Report for 016 Test lane: `assert_eq`, `assert_ne` and operand rendering (`test/02b`)

## Result
Done. `assert_eq` / `assert_ne` / `check_eq` / `check_ne` ship as `nv::test`
intrinsics with `Equatable` + `Debug` bounds. Failures show operand source and
`Debug` values plus a Vitest-style `- Expected` / `+ Received` line diff for
long strings, lists, maps and records. Draft PR opened; merge gate green aside
from the known fusevm flake under parallel jobs.

## Changes
- Worktree: `../nieve-test/`, branch `test/02b-equality` (gh stack on `main`
  `a5a4711`).
- Commit: `46d0ff0` — Add assert_eq/assert_ne and soft check_* with Debug diffs.
- Draft PR: [#193](https://github.com/dxkbroom/nieve/pull/193)
  (`main` ← `test/02b-equality`).

Delivered:
- Bundled declarations in `nv::test` for the four equality forms.
- Tree-evaluator intrinsics: structural compare, soft vs hard, operand spans,
  Debug rendering, LCS line diffs.
- Default reporter prints actual/expected source + Debug and the diff.
- `Equatable` for `Vec<T>` so collection equality type-checks.
- Examples under `examples/test/equality.nv`; `parser_test.nv` and the reference
  page updated; usage choices refreshed; corpus snapshot blessed.
- Plain `assert`/`check` also print call-operand Debug lines on failure.

## Checks
| Check | Result |
| --- | --- |
| `cargo fmt --all -- --check` | pass |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | pass |
| `cargo test --workspace --locked --exclude fusevm` | pass |
| `cargo test -p fusevm --test v0_12_2_apis -- --test-threads=1` | pass (5747) |
| `cargo test --workspace --locked` (parallel) | fusevm `v0_12_2_apis` cascade (known flake) |
| `rumdl check docs/reference/syntax/test.md` | pass |
| `mise run render` | pass (usage topic aliases) |
| Smoke: `nieve test examples/test/equality.nv` | pass (8 passed) |
| CLI: `test_lists_discovered_tests_in_text_and_json` | pass |

Gate logs: `../nieve-test/_gate-016-logs/` (local, not committed).
`CARGO_BUILD_JOBS=2`.

## Deviations and decisions
- Equality compare in the tree evaluator is structural `ConstValue` equality;
  the `Equatable` bound is check-time. Calling user `equals` bodies is not
  wired yet.
- Debug rendering approximates bundled `nv::text` forms in Rust (needed for
  records/lists without re-entering Nieve `Debug`).
- Added `Equatable for Vec<T>` in `collections.nv` so `assert_eq` on vectors
  type-checks; other collection storages still need their own impls later.
- Branched from `origin/main` (`a5a4711`) as instructed; `test/02-runner` is
  already merged, so this is a one-layer stack on trunk.

## Problems and open questions
None blocking. Character-level string diffs and Map `Equatable` remain later
polish (`test/03` reporters can deepen presentation).

## Next
Planner marks #193 ready and merges. Lane continues with later `test/03+`
tasks when scheduled.
