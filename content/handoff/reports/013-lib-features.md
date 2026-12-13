# Report for 013 Library lane: language features (`lib/01`–`lib/07`)

## Result

Done. Seven draft PRs in gh stack #187 on `origin/main` `716afc6` in worktree
`nieve-lib/`. Language features for the methods batch are implemented (trait
defaults, bound ops, effect forward, variant-as-fn, field visibility, integer
overflow/widths, assign/toggle). The confirmed scope_tests blocker on
`lib/07` was two salsa invalidation bugs in analysis (not assign-toggle itself):
`declaring_trait` and `field_visible` were reading whole `package_scope` from
`BodyResolver`. Both are now keyed projections. Tip merge gate (fmt, clippy,
workspace test, nvim:test, rumdl, site:build) passed with real exits. `014`
stays blocked until the planner merges this stack.

## Changes

Stack #187 (drafts #180–#186), tips:

| Branch | Tip | PR |
| --- | --- | --- |
| `lib/01-trait-defaults` | `fc8fc8e` | [#180](https://github.com/dxkbroom/nieve/pull/180) |
| `lib/02-bound-ops` | `897c8c5` | [#181](https://github.com/dxkbroom/nieve/pull/181) |
| `lib/03-effect-forward` | `27a887c` | [#182](https://github.com/dxkbroom/nieve/pull/182) |
| `lib/04-variant-as-fn` | `3954228` | [#183](https://github.com/dxkbroom/nieve/pull/183) |
| `lib/05-field-visibility` | `4ed09d4` | [#184](https://github.com/dxkbroom/nieve/pull/184) |
| `lib/06-overflow-and-widths` | `aa17745` | [#185](https://github.com/dxkbroom/nieve/pull/185) |
| `lib/07-assign-toggle` | `9f4d8db` | [#186](https://github.com/dxkbroom/nieve/pull/186) |

Notable fixes on the way:

- `lib/01` `fc8fc8e`: keyed `declaring_trait` salsa query (fixes
  `prepending_shifts_unchanged_reference_offsets`; regression started at trait
  defaults vs main).
- `lib/05` `ca90a6a` (ancestor of `4ed09d4`): keyed `public_fields` for
  `field_visible` (fixes `an_unrelated_record_keeps_field_access_cached` and
  `an_unrelated_impl_does_not_rerun_bodies_that_never_use_that_type`).
- `lib/05` / `lib/06`: nvim smoke hover expectations for `pub` RetryPolicy fields
  and Int `add` overflow wording.
- Overflow traps via existing checked paths; wrapping/checked APIs as intrinsics
  returning `Option` (checked bodies are not supported in the interpreter yet);
  `add_assign` / `Bool.toggle` / concat assign; variant-as-fn; Rust-style `pub`
  fields; grammar allows `self =` for compound updates.

## Checks

On tip `lib/07-assign-toggle` @ `9f4d8db`, worktree `target/`,
`CARGO_BUILD_JOBS=2` (waited when loadavg1 > 16):

- `cargo fmt --check`: **pass** (`FMT:0`, `tmp/013-logs/07-fmt-tip.log` /
  `gate-fmt.log`).
- `cargo clippy --workspace --all-targets -- -D warnings`: **pass**
  (`CLIPPY:0`, `tmp/013-logs/07-clippy-tip.log`).
- `cargo test --workspace --no-fail-fast`: **pass** (`TEST_EXIT:0`,
  `tmp/013-logs/07-test-nofail.log`; includes CLI 35, analysis 199, session 109 /
  4 ignored, lsp 34, syntax 51). Earlier single-run flakes (`Os NotFound` in
  LSP incremental documents and syntax reparse) passed on isolated retry
  (`lsp-incr-retry.log`, `syntax-reparse-fail.log`).
- Isolated scope retests after the salsa fixes: prepend / unrelated_record /
  unrelated_impl all **pass** on tip.
- `mise run nvim:test`: **pass** after one quick-fix timeout retry
  (`07-nvim-retry.log`; first attempt timed out under load, `07-nvim.log`).
- `rumdl check` on changed Markdown: **pass** (`07-rumdl.log`).
- `mise run site:build`: **pass** (`SITE_EXIT:0`, `07-site-build.log`; 136 guide
  examples checked).
- `mise run render`: not run (no CLI usage/man surface change in this stack).
- `mise run bench:incremental` (release): **exit 101** —
  `latency_tests::large_file_report` asserts 8k cold check ≤ ~286 ms post-#59;
  measured **434.2 ms** under loadavg1 ≈ 12 (single run). Same absolute gate is
  known noisy on this machine (task 017 quiet stock median ≈ 398 ms). Incremental
  shape looks right after the cache fixes: 8k prepend reports `infer_body=1`.
  Other latency probes in the same run passed. Logs:
  `tmp/013-logs/bench-incremental.log`.

Full workspace gate was run on the tip only (contains all lower-layer commits).
Planner should still re-gate each PR head before merge.

## Deviations and decisions

- Kept `#[op::provided_by(Ordered)]` on `less_than` (lib/02 design); Int stays an
  alias of Int64 and remains unambiguous.
- Did not update scope test expectations; analysis was wrong to depend on whole
  `package_scope` for field visibility and declaring-trait lookups.
- Force-pushed own unmerged `lib/*` branches with lease via `gh stack submit` /
  push after restacks. Main checkout `nieve/` was not edited.

## Problems and open questions

- 8k absolute cold-check assert still fails under parallel-lane load; treat as
  machine noise unless a quiet re-measure vs `716afc6` shows a real tip
  regression. Incremental invalidation for the three reported scope tests is
  fixed.
- Task `014` remains `blocked` until this stack merges (planner flip).

## Next

Planner gates and merges stack #187 (`#180`–`#186`). Do not start `014` until
flipped from blocked.
