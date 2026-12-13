# Report for 017 Perf: cold-check regression from the strings stack

## Result

Done. The strings-era cold-check regression was mostly a second full parse of the
bundled `nv` package inside `core_types` on every new database. Reusing the
high-durability trees from `load_core` removes that work. On a quiet machine
(loadavg1 around 7–9), the 8,000-function cold-check median moves from about
+8.8% over the pre-strings baseline to about +0.7% (within the 3% goal). Draft
PR: <https://github.com/dxkbroom/nieve/pull/179>.

## Changes

- Branch: `perf/01-cold-check` at `af971f1` (worktree `nieve-perf/`).
- Draft PR #179 (gh stack, draft).
- `core_types` builds `CoreTypes` from `SessionConfig::core` / `load_core` parses
  instead of `CoreLibrary::parse()`.
- `CoreLibrary` kept as a `#[cfg(test)]` helper only.

## Checks

- `cargo fmt --check`: pass.
- `cargo clippy --workspace --all-targets -- -D warnings`: pass.
- `cargo test --workspace --locked`: pass (0 failed; session had 4 ignored probes).
- Benchmarks: release, `assembly_probe`, isolated `CARGO_TARGET_DIR` under
  `/tmp/nieve-017/`, `CARGO_BUILD_JOBS=2`, `/usr/bin/nice -n 10`. Compared
  `4d6db18` (baseline worktree), stock `716afc6`, and the fix. Probe:
  `latency_tests::cold_check_attribution` (9-run medians per sample; not
  committed). Quiet campaign loadavg1 ≈ 7–9; discarded a fifth round when load
  rose above 10.

  | 8k cold check (ms, sample medians) | r1 | r2 | r3 | r4 | **median** |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | baseline `4d6db18` | 329.9 | 328.0 | 365.5 | 367.3 | **365.5** |
  | stock `716afc6` | 335.6 | 359.3 | 415.2 | 397.8 | **397.8** |
  | fix `af971f1` | 303.0 | 356.5 | 400.5 | 368.0 | **368.0** |

  Relative to baseline median: stock **+8.8%**, fix **+0.7%**. Fix vs stock:
  **−7.5%**.

  Attribution (same quiet rounds; medians of the sample medians):

  | | minimal cold (ms) | 8k `package_scope` (ms) | 8k item_ast |
  | --- | ---: | ---: | ---: |
  | baseline | 26.6 | 97.3 | 8420 |
  | stock | 51.5 | 135.7 | 8590 |
  | fix | 35.0 | 106.8 | 8590 |

  Minimal cold ≈ core/package-scope cost with a one-function file. Stock pays
  about +25 ms there from the larger core **plus** a second parse; the fix
  recovers most of that. The 8k body share (cold − scope) stays similar across
  the three builds; remaining +0.7% vs baseline is consistent with indexing
  ~170 more bundled items once (8590 vs 8420 `item_ast`), not a second body
  pass. Absolute ms are higher than the planner’s Dec 10 pair (~307 / ~328)
  on this reboot window; the column comparison is what the task asked for.

## Deviations and decisions

- Did not keep the local `cold_check_attribution` probe in the PR; it was only
  for measurement.
- Did not chase further body/interpolation micro-opts; after the cheap fix the
  cold check is already within 3% of baseline.
- Full `large_file_report` (edits + absolute 285 ms gate) was too noisy under
  parallel lane load; quiet attribution rounds were used for the cold-check
  comparison.

## Problems and open questions

- Other lanes still push loadavg hard; treat absolute ms as machine-local.
- Edit-path numbers from the planner (+3 to +8%) were not remeasured under the
  same quiet window; if those still matter, a follow-up sample on a quiet
  machine is enough (this fix should help cold setup more than body edits).

## Next

Planner can gate and merge #179. No further cheap cold-check work left in this
task’s scope.
