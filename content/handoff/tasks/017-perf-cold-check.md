status: merged
lane: plan
next: stop

# 017 Perf: cold-check regression from the strings stack

## Goal
The strings stack made the 8,000-function cold check slower. Bring it back within about 3 percent
of before the strings stack where this is cheap, and explain the rest.

## Context
- Planner's measurements, release, same machine, Dec 10, two runs, with other builds running (main at
  `4d6db18` failed the absolute 285 ms gate by itself, so compare the two columns, not the gate):

  | 8,000 functions | before strings | after strings | change |
  | --- | --- | --- | --- |
  | cold check | 307.4 / 312.7 ms | 327.5 / 339.5 ms | +6.5 to +8.6 percent |
  | signature edit + check | 235.4 / 236.3 | 243.3 / 248.1 | +3 to +5 percent |
  | prepend, middle, remove edit + check | 261 / 255 / 279 | 272 / 271 / 300 | +4 to +8 percent |
  | body edit + check | 87.7 / 86.9 | 84.0 / 84.6 | about 3 percent faster |

  The 1,000 and 2,000 function sections moved the same way. Command:
  `mise run bench:incremental` (or `cargo test --locked --release -p nieve_session --features assembly_probe
  latency_tests::large_file_report -- --ignored --nocapture --test-threads=1`).
- Likely causes to check first (a guess, not a diagnosis): a larger bundled core library to load and
  analyze on a cold start, the new interpolation and literal lowering in `infer_body`, and the
  provider-supply walk in operations (`resolve/operations.rs`).
- Base: current `origin/main`. Worktree: a new `../nieve-perf/`; branch `perf/01-cold-check`. The
  baseline for comparison is `4d6db18` (create a second worktree for it).

## Scope
- Profile where the extra cold-check time goes; fix what is cheap and safe (caching, avoiding repeated
  work, avoiding work for files that have no interpolation). Keep the per-item query shape.
- If the rest is the cost of a bigger bundled library, say so with numbers and stop.
- Run the benchmarks on a quiet machine, several runs, report medians.

## Out of scope
- Features, grammar, the evaluator's behaviour.

## Checks
- The merge gate; the benchmark before and after, as a table.

## Done when
- A draft PR (or no PR and a report saying nothing cheap is left), `reports/017-perf-cold-check.md` with
  the numbers.

## Review notes

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
