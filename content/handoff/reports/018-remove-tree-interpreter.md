# Report for 018 Use FuseVM for runtime and compile-time execution

## Result

In progress. The runtime cutover through `vm/19` passed its gates. Phase 6 switches the checker
to FuseVM and removes compiler tree execution. The draft stack runs both requested host examples
through the public embedding API. The tip passed the full workspace and release golden suites.
Intermediate draft gates are in progress. The tip met the relative cold-check budget, while
the official benchmark exited at its absolute timing guard.

## Changes

- `vm/07-parity-ledger`, `3dcb898`, [draft #213](https://github.com/dxkbroom/nieve/pull/213).
- `vm/08-typed-calls`, `25a172f`, [draft #214](https://github.com/dxkbroom/nieve/pull/214).
- `vm/09-intrinsics-numeric`, `23ad2c5`, [draft #216](https://github.com/dxkbroom/nieve/pull/216).
- `vm/10-intrinsics-text`, `f7ba0a7`, [draft #217](https://github.com/dxkbroom/nieve/pull/217).
- `vm/11-errors-and-asserts`, `3f3a32c`, [draft #218](https://github.com/dxkbroom/nieve/pull/218).
- `vm/12-syntax-gaps`, `fcb160a`, [draft #219](https://github.com/dxkbroom/nieve/pull/219).
- `vm/13-values-and-patterns`, `5ae7513`, [draft #220](https://github.com/dxkbroom/nieve/pull/220).
- `vm/14-limits`, `4fea443`, [draft #221](https://github.com/dxkbroom/nieve/pull/221).
- `vm/15-parity-green`, `86a8ea8`, [draft #222](https://github.com/dxkbroom/nieve/pull/222).
- `vm/16-switch-callers`, `2f79974`, [draft #223](https://github.com/dxkbroom/nieve/pull/223).
- `vm/17-golden`, `859cb98`, [draft #224](https://github.com/dxkbroom/nieve/pull/224).
- `vm/18-delete-tree`, `5911462`, [draft #225](https://github.com/dxkbroom/nieve/pull/225).
  Removes runtime engine selection and regenerates the CLI spec and man page.
- `vm/18b-delete-runtime-evaluator`, `7764ddc`,
  [draft #226](https://github.com/dxkbroom/nieve/pull/226). Removes the runtime evaluator.
  The code removal is split to keep each draft under about 800 changed lines.
- `vm/19-docs-generated`, `d474c2e`, [draft #227](https://github.com/dxkbroom/nieve/pull/227).
  Updates the runtime docs and public limits documentation.
- `vm/20-comptime-formatter`, `6824170`, [draft #228](https://github.com/dxkbroom/nieve/pull/228).
  Pins compiler and runtime output for a shared string formatter and an unsaved helper edit.
- `vm/21-vm-execution-boundary`, `03cab36`,
  [draft #229](https://github.com/dxkbroom/nieve/pull/229). Removes the VM's analysis dependency.
- `vm/22-comptime-vm-formatter`, `64a098a`,
  [draft #230](https://github.com/dxkbroom/nieve/pull/230). Projects the first verified attribute
  programs through HIR, Nieve IR, and FuseVM.
- `vm/23-comptime-call-site-defaults`, `106c1b1`,
  [draft #231](https://github.com/dxkbroom/nieve/pull/231). Checks a runtime-only default at
  omission.
- `vm/24-comptime-local-helpers`, `6238321`,
  [draft #232](https://github.com/dxkbroom/nieve/pull/232). Allows checked same-package helpers.
- `vm/25-comptime-closed-values`, `c7b6831`,
  [draft #233](https://github.com/dxkbroom/nieve/pull/233). Projects scalar and aggregate values.
- `vm/26-comptime-snapshot-queries`, `fbbfa6d`,
  [draft #234](https://github.com/dxkbroom/nieve/pull/234). Gives compiler VM runs tracked resource
  and reflection queries without runtime host authority.
- `vm/27-comptime-call-execution`, `6e463c9`,
  [draft #235](https://github.com/dxkbroom/nieve/pull/235). Projects typed patterns, defaults and
  local write-back.
- `vm/28-comptime-source-diagnostics`, `00cc18f`,
  [draft #236](https://github.com/dxkbroom/nieve/pull/236). Preserves query error kinds and guest
  spans. Eight direct VM tests, formatting and strict workspace Clippy passed.
- `vm/29-comptime-parity`, `13e9adf`, [draft #237](https://github.com/dxkbroom/nieve/pull/237).
  Projects caller-relative compiler errors and tests the actual host iterator example through
  the embedding API.
- `vm/30-comptime-helper-defaults`, `fbf5350`,
  [draft #238](https://github.com/dxkbroom/nieve/pull/238). Extends caller-phase default checking
  to verified ordinary functions.
- `vm/31-comptime-promise-checks`, `556602f`,
  [draft #239](https://github.com/dxkbroom/nieve/pull/239). Checks marked declarations without a
  compile-time caller and reports an ineligible reachable helper at the call from the promise.
- `vm/32-comptime-vm-parity`, `c2ba8f8`,
  [draft #240](https://github.com/dxkbroom/nieve/pull/240). Preserves wide integers, characters,
  bytes, arithmetic source spans, and mutable builder fields used during Markdown interpolation.
- `vm/33-delete-comptime-tree`, `223266a`,
  [draft #241](https://github.com/dxkbroom/nieve/pull/241). Switches tracked and bootstrap
  compiler execution to FuseVM and deletes the tree evaluator and duplicate numeric operations.
- `vm/34-named-function-values`, `dd44b5c`,
  [draft #242](https://github.com/dxkbroom/nieve/pull/242). Runs named function values and
  the checked callback for `Result.map_err`.
- `vm/35-try-report-embedding`, `066432d`,
  [draft #243](https://github.com/dxkbroom/nieve/pull/243). Runs `try_report`, report
  context changes and the checked-in configuration example through the host boundary.
- `vm/36-materialize-constants`, `ed68196`,
  [draft #244](https://github.com/dxkbroom/nieve/pull/244). Materializes nested typed literals
  and constants. Reports an opaque member by its field path at the runtime reference.
- `vm/37-compiler-variant-identity`, `200e800`,
  [draft #245](https://github.com/dxkbroom/nieve/pull/245). Keeps enum ownership on compiler
  queries and matches native checked results and character values in the VM.
- [Stack #215](https://github.com/dxkbroom/nieve/stack/215), based on `origin/main` at `4f87ee7`.
  A dry-run merge of the tip into `origin/main` at `0e94695` was conflict-free.
- The CLI parity test now uses Cargo's binary for the test build. The VM links reachable bodies by
  checked callable identity and passes exact module, name, kind and overload keys to hosts.
  It identifies compiler intrinsics by their declaration's hook.

## Checks

- 07 parity, formatting and Clippy passed. The full test retry reported 7,956 passed and four
  ignored before a Rustdoc dependency lookup failure during concurrent builds. A subsequent
  `cargo test --workspace --doc` on 07 passed. An earlier parallel run also encountered a FuseVM
  shared-counter test failure. See `nieve-vm/_gate-018/07-*.log`.
- 08 formatting, Clippy, focused parity and workspace unit and integration tests passed. The
  workspace run reached Rustdoc after the worktree advanced, and Rustdoc read newer sources.
  A separate `cargo test --workspace --doc` on archived 08 sources passed.
- The 8,000-function cold check measured 351.04 ms on 07 and 339.25 ms on 08 (3.36% faster).
  Query counts were identical. The probe exited 101 on both branches against its existing
  reference of about 286 ms. See `nieve-vm/_gate-018/08-bench-{base,head}.log`.
- 09 passed formatting, Clippy, and all six focused parity tests, including the 12 signed and
  unsigned arithmetic trap cases. Workspace doctests, unit tests, and integration tests passed.
- 10 passed formatting, Clippy, and the seven focused parity tests, including Unicode text,
  character and byte literals, and builder mutation.
- 11 passed formatting, Clippy, and all ten focused parity tests. Those include uncaught throws,
  nested VM catches, and exact assertion report comparisons with timing normalized.
- 12 passed formatting, Clippy, doctests, and 12 focused parity tests. The host iterator regression
  passed and called `open_lines` once and `next` through the terminating `.None`.
- 13 passed formatting, Clippy, 15 focused parity tests, chunk snapshots, repeated embedding
  execution, and map round-tripping through a host. Workspace doctests, unit tests, and integration
  tests passed.
- 14 passed Clippy, chunk tests, and targeted limit checks for recursion, strings, and VM fuel.
- 15 passed all 15 runtime parity tests with the skip table empty.
- 16 passed the workspace compile check, 16 session host tests, and 14 embedding tests.
  The CLI suite passed 40 tests. Its generated-usage check passed on retry after rendering.
- 17 passed formatting, workspace Clippy with warnings denied, and both golden suites on the
  default VM after capturing from the tree
  interpreter. The run fixtures cover 28 invocations, and the test-runner fixtures cover execution
  in text and listing in text and JSON. The text intrinsic fixture preserves a trailing space from
  stdout.

The saved workspace logs report the counts below. Doctest retries for 07 through 11 ran
separately after the initial workspace command failed during Rustdoc.

| Branch | Test passes in workspace log | Ignored | Workspace exit | Doctest exit |
| --- | ---: | ---: | --- | ---: |
| 07 | 7,956 | 4 | 1, Rustdoc | 0 |
| 08 | 7,959 | 4 | 1, Rustdoc | 0 |
| 09 | 7,960 | 4 | 1, Rustdoc | 0 |
| 10 | 7,961 | 4 | 1, Rustdoc | 0 |
| 11 | 7,964 | 4 | 1, Rustdoc | 0 |
| 12 | 7,962 | 4 | 0, unit and integration | 0 |
| 13 | 7,968 | 4 | 0, unit and integration | 0 |

The report covers focused checks for 14 through 16. Full workspace logs on those individual heads
are queued in a separate checkout. On 17, the default debug run exited 101 after 7,157 passes and
one failure in the unchanged FuseVM shell test
`request_halt_after_pipeline_end_subshell_end_both_complete_before_halt`. Its shared call counter
read 2 where the test expected 1. All 5,747 tests in that FuseVM binary passed in a single-threaded
retry. The debug retry of the remaining crates passed 40 CLI tests and failed the bundled-source
check while sharing a debug target directory with the exact-head checkout. The CLI identifies its
bundled source by checkout path. The affected check passed in the separate release target and on the
14 checkout. A debug retry is queued after the exact-head runs so only one checkout uses the debug
target at a time. The release suite exited 0 with 7,974 passed and four ignored, including doctests.

A host reboot interrupted the exact-head debug checks and the isolated branch 17 retry.
The recorded tests before interruption contained no failures. On 14, the resumed run
covers the remaining syntax and VM tests and then all doctests. On 17, the isolated
debug retry restarted and passed all 41 CLI tests, both regular goldens, and 12 runtime parity
tests. The completed debug retry excluded FuseVM and exited 0 with 521 passes and five ignored.
The default-fuel golden passed separately in release. The FuseVM suite already passed in release
and in the targeted single-threaded debug retry.

To rerun the capture and comparison on `vm/17-golden`:

```sh
NIEVE_BLESS_GOLDEN=1 cargo test --test golden
git diff --exit-code -- tests/golden
cargo test --test golden
```

The first command runs the tree interpreter and writes the fixtures. The second shows any
difference from the committed capture. The third checks the same fixtures using the default VM.

## Release runtime benchmark

`mise run bench:run` alternates engines on the same release binary. The median and the
min–max range are end-to-end wall times in milliseconds, including analysis and process startup.
The host is an AMD Ryzen 7 7735HS with 16 logical CPUs. Other jobs were active on the host during
this run, so these measurements are preliminary. Raw measurements and host metadata are in
`nieve-vm/_gate-018/17-bench.log` and `nieve-vm/_gate-018/17-bench-machine.log`.

| Workload | Tree median (range) | VM median (range) | VM change |
| --- | ---: | ---: | ---: |
| Cold hello | 131.96 (123.08–145.73) | 130.52 (125.07–136.19) | −1.09% |
| Cold fizzbuzz | 132.84 (127.99–149.61) | 133.80 (130.10–188.71) | +0.72% |
| 10 million additions | Unavailable | 2258.52 (2038.00–4091.31) | — |
| Fibonacci 30 | 1646.73 (1603.36–4862.43) | 1371.64 (1322.02–4292.89) | -16.71% |
| Test runner | 181.04 (167.01–211.04) | 182.29 (177.12–282.58) | +0.69% |

Each range summarizes 30 runs. The tree mode rejected the tight `while` benchmark with
exit 70. All four comparable CLI workloads landed within the 3% budget in this run. The
VM-default release workspace check passed in 993.97 seconds of wall time, including the build.
Only the CLI benchmarks have a same-build comparison against the tree interpreter.

Before deletion, `cargo build --release --bin nieve` as part of `mise run bench:run` took
1 minute 40 seconds on a partial build cache. The resulting binary measured 27,976,040 bytes.
Both figures are informational. The release and debug workspace checks overlap on this host,
so the release test wall time from this run is preliminary.

## Parity inventory

`bash tests/support/runtime_inventory.sh` passed. It found 22 CLI samples, 23 discovered tests
across the standalone and package test targets, and four scripts for named embedding entry points.
Full discovery output is in `nieve-vm/_gate-018/07-inventory-final.log`.

From 12 onward, 21 of 22 CLI examples match stdout, stderr and status byte for byte.
The remaining clock example passes a shape check on both engines. The standalone and package test
runners match in text and JSON listing. The base CLI supports JSON with `--list`.

The named embedding entries are `count_lines`, `player_joined`, `load`, and `start`. There is VM
execution coverage for the host iterator and tree/VM parity for repeated embedding calls and
map round-tripping. The parity table records the original runtime cutover observations.
Phase 6 adds embedding execution coverage for config loading and line counting below.

A separate release probe on `859cb98` used deterministic mock hosts with the original scripts.
The raw results are in `nieve-vm/_gate-018/17-embed-probe.log`.

| Entry | Tree runtime | VM runtime |
| --- | --- | --- |
| `load_config.nv::load` | Unsupported `try_report` after `read_file`, `parse_config` | Unsupported `load` before host calls |
| `routes.nv::start` | Unsupported `start` before host calls | Unsupported `start` before host calls |
| `count_lines.nv::count_lines` | Unsupported after `open_lines` | Returns 0 after `open_lines`, `next` |

The route failure matched. The config failure and its host calls differed, and the VM line
iterator ran beyond the point where the tree interpreter stopped.

## Deviations and decisions

- The differential test lives in the root integration suite so it runs against the CLI built for
  that exact Cargo invocation.
- Lambda lowering now fails explicitly and the VM compiles the entry first. The existing fixture
  reports the same failure as the tree evaluator after linking callees.
- The seeded random and unsupported lambda examples already match. They are compared directly.
  The wall-clock sample has a shape check on both engines.
- UInt64 values above the signed range use VM object handles for host conversion. Smaller values use
  FuseVM integers. Floats keep IEEE division behavior, and checked arithmetic returns Option
  variants. Numeric literal hooks run during lowering on the compile-time path.

## Problems and open questions

- The loop benchmark uses a tight `while` loop. The tree evaluator reports an unsupported
  expression for this syntax, so the benchmark cannot yield a tree-to-VM ratio for this workload.
- The tree evaluator also rejects the loop used for the VM fuel regression. Fuel is verified
  in the VM regression test, and recursion and string limits have differential coverage.
  A bounded-recursion CLI fixture also exhausted the default fuel on both engines, yielding
  status 1 and the same stderr. The release VM took 167 seconds under shared host load.
  Its golden runs explicitly with `cargo test --release --test golden -- --include-ignored`.
  Capture on the final fixture path passed. The full release comparison passed all three goldens.
  Clippy passed on the updated release golden test with warnings denied.
- The release workspace wall-time comparison still needs a tree baseline.

## Evaluator dependencies for removal

- `nieve run` and `nieve test` select `Snapshot::run` on the default path.
  `nieve task` goes through the same VM-backed runner, and `nieve_embed` calls
  `Snapshot::run_argv`, which delegates to `Snapshot::run`.
  Direct tree runtime calls remain in the explicit oracle paths and comparison tests.
- `semantic/resolve.rs` calls `eval::evaluate` when resolving compile-time constants.
- `db/evaluation.rs` compiles literal and attribute bodies through the semantic resolver.
  Those paths still need the evaluator and its program representation.
- `db/run.rs` is the caller that supplies a runtime host to the evaluator. The compile-time
  program runner currently shares that entry internally, so removal needs to preserve
  `evaluate_with_programs` and its compile-time limits while untangling the host path.
- The VM currently shares text operations through `eval/text_intrinsics.rs`. Keep the VM
  behavior and audit compile-time reachability before removing individual evaluator operations.

## Runtime removal

The user explicitly accepted the documented deviations and asked to remove the old runtime.
The CLI flags, test environment selector, session hook, compiler runtime lowering, and evaluator
host callback are gone. The benchmark task measures the supported VM runtime. The earlier
same-build comparison remains reproducible on the golden branch.

`crates/nieve_analysis/src/db/run.rs` was deleted. Assertion execution and reports are handled
by the VM. The formatting helpers for assertion operands remain shared with compile-time value
formatting through `db/host_api.rs`. Compile-time text intrinsics, resource lookup, and
reflection remain in the evaluator. The 512 MiB run and test threads remain as specified in the
caller migration. The public depth limit is a `u16`, so the 100,000-frame criterion cannot be
expressed with that API.

## Removal verification

- The stack removes 1,108 lines and adds 204 relative to `859cb98`. The only deleted file
  is `crates/nieve_analysis/src/db/run.rs`. Both repository searches exited 1 with empty
  output. The searches cover the requested terminology and the removed runtime symbols.
- `mise run render` exited 0. The Usage spec drops `--vm` and hidden `--tree`; the man page
  drops the `--vm` entry. Regenerated completions and the config schema are byte-identical.
- Regenerating the diagnostic reference and corpus snapshot with `NIEVE_BLESS=1` exited 0
  for both. Neither file changed. All committed runtime goldens are also byte-identical.
- On `d474c2e`, `cargo test --release --test golden --test runtime_parity -- --include-ignored`
  exited 0. All three goldens, including default fuel exhaustion, and all seven direct runtime
  checks passed with the runtime evaluator removed.
- The release binary ran the hello example with exit 0. The former switches are treated as
  file names and return exit 2.
- The release CLI build completed in 106.07 seconds and produced a 28,057,608-byte binary.
  That is 81,568 bytes larger than the phase-3 binary. Both build measurements used
  partial caches under different host load. These figures are informational.

## Phase 6

- The shared formatter uses two checked overloads. The string overload mutates a builder;
  the attribute and `main` expect the same string. The session test passed before migration.
  An unsaved edit changes the builder prefix, and the checker reports the resulting attribute
  failure at the attribute use. Updating the expected string restores the check and runtime result.
- The VM accepts pure primitive and formatting callbacks from its caller. Execution values and
  callable identities are defined in the lower-level IR crate and remain re-exported at the
  existing analysis, session, and embedding API paths. Workspace Clippy passed at the boundary.
- The first VM compiler path handles scalar attribute programs. It runs without runtime host
  authority, uses the existing compile-time fuel and depth limits, and compares its result
  with the reference before adopting it. Literal token materialization and original
  diagnostic reporting still use the reference in this slice. The direct VM assertions passed
  for both a builder program and the checked formatter fixture. The fixture test calls the
  VM path directly before and after an unsaved edit, so the reference cannot mask a refusal.
- The exact 20, 21, and 22 workspace gates passed with 7,970, 7,970, and 7,972 passes
  respectively, with five ignored on each. Formatting and Clippy passed on all three heads.
- The call-site test supplies a compile-time value to a marked helper with a host-backed default.
  Omitting it in an attribute reports the default as runtime-only. Omitting it at runtime calls
  the host once and returns its value. The package test verifies that a foreign helper needs an
  explicit promise and may then call a checked ordinary helper from its own package.
- The direct VM materialization test returned a record containing a map and list, with the
  original record identity. Compiler snapshot callbacks also passed direct tests for replacing a
  named resource and renaming a reflected field through an unsaved edit.
- The eight on-VM analyzer tests passed on 29. The ordinary and marked default cases passed on
  30. On 31, all 218 analyzer unit tests passed, along with strict workspace Clippy. The promise
  regression checks both direct host access and an indirect call after an unsaved edit.
- The 29 comparison of VM and reference outputs found bootstrap literals with no decoder,
  runtime-only default omissions, and errors reported at a callee span instead of the checked
  caller span. Those were corrected in the projection. The repeat audit showed no differences
  in its session corpus pass. The separate detached-file check passed with both invalid
  examples updated to call a genuinely runtime-only declaration.
- `Engine::call` ran the checked-in `count_lines.nv` with two host lines and returned 2.
  The host recorded `open_lines`, then three `next` calls, including the end of the stream.
- `mise run bench:incremental` on 21 and 22 exited 101 on both heads. The single 8,000-function cold
  sample was 1,297.72 ms on 21 and 345.48 ms on 22, above the probe's 285 ms guard. The observed
  query counts matched. Host load differed across runs, so the results do not establish the
  3% gate. Logs are in `nieve-vm/_gate-018/22-bench-{base,head}.log`.
- The VM-only session trial recorded 118 passes and four ignored, including the corpus
  snapshot, unsaved formatter and derive checks. The focused analyzer evaluator suite recorded
  18 passes, including wide scalar transport, nested loop fuel, depth, throws and arithmetic
  source spans. The 23 workspace gate recorded 7,973 passes, five ignored and zero failures.
- The 35 embedding suite passed all 18 tests. The production `load_config.nv` script called
  `read_file` and `parse_config` in that order. The typed guest throw test also passed through
  `try_report`, `map_err`, `change_context` and rethrow. Host callback errors still use the existing
  `RunError::Host` contract.
- The first full CLI check of the VM cutover found a Markdown interpolation regression when a
  mutating builder was stored in a field. The fix went into 32 and the checked-in interpolation
  example passed. A build whose bundled paths came from a different worktree failed the checkout
  trust test. The restacked head is being rebuilt in an isolated target directory.
- The first 31-to-33 pair measured 329.90 ms and 398.97 ms for the 8,000-function cold check.
  Both exited 101 against the probe's approximately 286 ms guard. The separate interpolation
  probe measured plain medians of 287.97 ms and 290.39 ms and interpolated medians of 1,386.18 ms
  and 1,376.95 ms. This pair does not establish the 3 percent gate. See
  `nieve-vm/_gate-018/33-bench-{base,head}.log`.
- On 37, all 12 focused VM tests passed. The full workspace formatting and strict Clippy
  commands exited zero. The corrected head recorded 41 CLI, 222 analyzer, and 20 embedding
  passes, plus two golden passes and one opt-in fuel golden. Direct CLI checks accepted
  the Markdown interpolation example, ran the
  shared formatter with output `[old][number]`, and ran the parser test example with four
  passes and two declared skips. Regenerating the diagnostics reference and session corpus
  exited zero and produced no diff. All three release goldens passed on `de4fb83`, including
  the opt-in fuel case. The golden suite ran for 57.51 seconds after compilation.
- A supplemental CPU-pinned comparison took 14 cold-check samples per revision, alternating
  seven-sample batches on CPU 15. The corrected head `de4fb83` had a 341.23 ms median versus
  352.25 ms on the pre-cutover `556602f`, a 3.13 percent improvement. The two head batch medians
  changed by minus 2.64 and plus 0.89 percent against the respective base batches. This comparison
  meets the relative 3 percent budget. The official command on the corrected head recorded
  383.58 ms and exited 101 because its separate absolute guard is approximately 286 ms.
  Three of its four tests passed. Logs are in
  `nieve-vm/_gate-018/018-paired-confirm-{base,final}.log` and `37-bench-exact.log`.
- The original 35 workspace run caught a mistaken function reference in desugared runtime
  interpolation. The fix in 34 keeps the checker's first resolved binding for the expression.
  The focused runtime parity test passed on the corrected 34 source. Restacking preserved the
  exact source trees of 36 and 37. Their previously green full runs and the tip's performance
  and release golden samples used those identical trees. Fresh gate runs are in progress.
- The first concurrent 30 workspace run failed a FuseVM subshell test that asserted a shared
  counter. The same integration binary passed all 5,747 cases when rerun serially. The workspace
  log retains the original failure, and the serial retry has its own exit status.
- The code guard for `struct Evaluator`, `evaluate_with_programs`, `--tree`, `--vm`,
  `run_tree`, and `run_vm` returned no matches in production crates or CLI sources. The
  compile-time cutover commit removed 756 lines and added 13. It retained the checked expression
  projection, snapshot queries, diagnostics, and shared pure operations.
- Full runtime removal gates on drafts 225 through 227 each recorded 7,969 passes and five
  ignored, with no failures. The ignored fuel golden also passed in the separate release run.

### Relative cold-check samples by draft

The pinned probe has two seven-sample batches per revision unless indicated. See
`nieve-vm/_gate-018/{draft}-relative-*.log` for the samples. Concurrent builds made some batches
noisy. The 24 retry isolated the benchmark from sibling workspace and benchmark runners.

| Draft | Base median | Head median | Change |
| --- | ---: | ---: | ---: |
| 21 | 351.57 ms | 335.83 ms | −4.48% |
| 22 | 318.94 ms | 329.04 ms | +3.17% |
| 22 retry | 460.58 ms | 465.45 ms | +1.06% |
| 23 | 322.74 ms | 319.50 ms | −1.01% |
| 24 initial | 424.46 ms | 453.82 ms | +6.92% |
| 24 retry | 1,059.71 ms | 1,107.32 ms | +4.49% |
| 24 balanced | 555.81 ms | 656.05 ms | +18.04% |
| 24 isolated, 28 samples | 769.98 ms | 688.45 ms | −10.59% |
| 25 | 593.55 ms | 510.69 ms | −13.96% |
| 26 | 994.94 ms | 1,017.49 ms | +2.27% |
| 27 | 464.67 ms | 474.10 ms | +2.03% |
| 28 | 400.92 ms | 408.52 ms | +1.90% |
| 30 | 578.53 ms | 514.63 ms | −11.05% |
| 31 | 601.30 ms | 591.45 ms | −1.64% |
| 33 | 1,012.58 ms | 843.92 ms | −16.66% |
| 34 before the binding fix | 1,139.01 ms | 1,130.04 ms | −0.79% |

<!-- Phase 6 exact gate results -->

| Draft | Commit | Format | Clippy | Workspace | Passed | Ignored |
| --- | --- | --- | --- | --- | ---: | ---: |
| 20 | `6824170` | 0 | 0 | 0 | 7,970 | 5 |
| 21 | `03cab36` | 0 | 0 | 0 | 7,970 | 5 |
| 22 | `64a098a` | 0 | 0 | 0 | 7,972 | 5 |
| 23 | `106c1b1` | 0 | 0 | 0 | 7,973 | 5 |
| 24 | `6238321` | 0 | 0 | 0 | 7,974 | 5 |
| 25 | `c7b6831` | 0 | 0 | 0 | 7,975 | 5 |
| 26 | `fbbfa6d` | 0 | 0 |  |  |  |
| 27 | `6e463c9` | 0 | 0 |  |  |  |
| 28 | `00cc18f` | 0 | 0 | 0 | 7,981 | 5 |
| 29 | `13e9adf` | 0 | 0 | 0 | 7,982 | 5 |
| 30 | `fbf5350` | 0 | 0 |  |  |  |
| 31 | `556602f` | 0 | 0 |  |  |  |
| 32 | `c2ba8f8` | 0 | 0 |  |  |  |
| 33 | `223266a` | 0 | 0 |  |  |  |
| 34 | `dd44b5c` | 0 | 0 |  |  |  |
| 35 | `066432d` | 0 | 0 |  |  |  |
| 36 | `d7aafda` | 0 | 0 | 0 | 7,990 | 5 |
| 37 | `200e800` | 0 | 0 |  |  |  |

<!-- End Phase 6 exact gate results -->

## Handoff

Task 018 remains `in-progress`. Draft stack #215 ends at #245, branch
`vm/37-compiler-variant-identity`, commit `200e800`. The 34–37 restack fixed binding
selection on the earlier named-function draft. The new 36 and 37 source trees are identical
to the previously verified `d7aafda` and `de4fb83`. The corrected 35 draft passed the
runtime interpolation parity case that failed before the restack.

- Work in `nieve-vm/`. Switch the detached checkout to the draft branch after the root
  gate finishes. Leave the PRs draft.
- Check `_gate-018/*-restacked-status.log` for exit codes and the matching
  `*-restacked-test.log` for failures. At handoff, 26, 27, 30–35 and the current 37 were
  running. The current 36 was queued behind 35. The scratch runner
  `_gate-018/run-restacked-gates` takes the absolute log, source and target directories
  followed by draft numbers. It skips a fully green status for the current commit.
  Preserve a separate source and target directory per running group.
- The 30 workspace run hit the shared-counter test failure documented above. Its serial
  FuseVM integration retry passed. Let the other workspace members finish, then record both
  results. If a clean one-command rerun is required, archive the original logs and run 30
  serially with `RUST_TEST_THREADS=1`. Two watchers stop the older sequential runners
  after 26 and 30 finish, because 27 and 31 already have separate runners.
- The relative benchmark queue is in `_gate-018/run-relative-gates`. At handoff it was
  checking 36. Draft 35 measured +5.07% under contention and −0.59% in a 28-sample
  isolated retry before the binding-only restack. The corrected tip met the relative
  budget at −3.13%. The official command measured 383.58 ms and exited 101 at the
  approximately 286 ms absolute guard. The pre-cutover revision also exceeded that guard.
- Refresh this table with `python3 _gate-018/refresh-report-gates.py` from `nieve-vm`.
  Mark the task `reported` once the remaining exact gates and benchmark disposition are
  recorded. The routes example still hits the original unsupported runtime path. Both
  requested embedding differences have passing execution tests.
