status: merged
lane: vm
next: stop

# 018 Use FuseVM for runtime and compile-time execution

## Goal
Use FuseVM to execute Nieve in both phases. The runtime cutover through `vm/19` is the
first milestone. Continue on the same draft stack to migrate the analyzer's compile-time callers.
The checker owns eligibility, source diagnostics and dependency tracking. Both phases execute
guest operations through the same FuseVM implementation.

Why now: two engines mean every language feature, library method and host operation is written and
debugged twice, and the VM stack (009) already exists. Each new feature that lands interpreter-only
makes the removal bigger. The design (D3, D5, D10 in
[Decisions](http://localhost:4317/notes/decisions)) assumes the VM is the engine.

The planner's rule for this task: **correctness first**. Nothing is deleted until the VM matches the
interpreter on every program we have, and the interpreter's behaviour is frozen as golden files.

## What "the tree interpreter" is (read this first)
There is no separate interpreter crate. The interpreter is the **compile-time evaluator**,
`crates/nieve_analysis/src/eval/` (`mod.rs`, `intrinsic.rs`, `format.rs`), which the analyzer uses
for constants, attributes, typed literals, reflection and `derive`. `nieve run` reuses it:
`db/run.rs` lowers checked runtime bodies into the evaluator's `Expression` tree
(`compile_runtime_body`, `Lowering.runtime = true`) and evaluates them with `evaluate_with_host`.

So there are two layers, and this task treats them differently:

| Layer | Used by | This task |
| :--- | :--- | :--- |
| **Runtime mode**: `db/run.rs`, `compile_runtime_body`, `host_forwarding_program`, `evaluate_with_host`, `Limits`, `HostCall`, `Kind::Host`, soft failures, the `Lowering.runtime` flag | `nieve run`, `nieve test`, embed, session | **Delete** (phase 4) |
| **Compile-time mode**: `evaluate`, `evaluate_with_programs`, the `Intrinsic` table, constants, attributes, literals, reflection, `nv::eval::*` diagnostics | the analyzer, on every `check` | Migrate callers to FuseVM above vm/19, then delete tree execution |

**Owner decision.** Keep compile-time evaluation as a language feature. Replace its execution
backend in this stack. The current dependency from `nieve_vm` to `nieve_analysis` rules out a
direct reverse dependency. Establish a cycle-free boundary for compiling a checked expression
and its reachable helpers while the surrounding package is still being analyzed.

## Current state (origin/main `4f87ee7`, Dec 13)

- `nieve run FILE` evaluates with the tree evaluator; `nieve run --vm` goes
  `function_hir` -> `nieve_ir` -> `nieve_vm::compile_functions` -> `run_compiled`.
- **The VM path is much narrower than "4 of 14 programs" suggests.** From the code
  (`crates/nieve_session/src/run.rs:153-203`, `crates/nieve_analysis/src/semantic/hir_lower.rs`):
  - It collects only the functions of the **entry file's own module** (`key.module != *module_path`
    is skipped). Functions of other modules, other packages and the **bundled core library**
    (`crates/nieve_core_lib/nv/src/*.nv`, about 4,000 lines of Nieve that implement strings,
    options, collections, formatting) are never compiled.
  - Calls are resolved by **signature string, then written name** (`call_info`, `short_name` in
    `nieve_vm/src/run.rs`), not by the checker's resolved callable. Overloads and same-named
    functions in different modules cannot be told apart.
  - Intrinsics: the interpreter has **107** (`eval/intrinsic.rs`); the VM knows **9 names**
    (`is_known_intrinsic`) plus its native integer ops.
  - HIR is untyped; string literals are decoded, interpolated strings lower as unsupported.
- Differential test: `crates/nieve_vm/tests/differential.rs`. `examples/run/` now holds **21**
  programs (the 009 report counted 14); **7 run** on both engines, **14 are on SKIP**. SKIP reasons
  are in the test and in [Report 009](http://localhost:4317/notes/handoff--reports--009-vm-run).
- Only `nieve run` has `--vm`. `nieve test`, `nieve_embed` and `Snapshot::run_argv` have no VM path.
- No benchmark covers the run path; `mise run bench:incremental` measures analysis only.

## Dependency inventory (audit of `origin/main` `4f87ee7`)

| Area | Path | Depends on the interpreter by | Change |
| :--- | :--- | :--- | :--- |
| Evaluator, runtime mode | `crates/nieve_analysis/src/eval/mod.rs` | `evaluate_with_host`, `Limits`, `HostCall`, `Kind::Host`, soft failures, `Intrinsic::{Assert,AssertEq,AssertNe,Check,CheckEq,CheckNe,Fail,ExpectThrows}` | delete runtime-only parts (phase 4) |
| Run driver | `crates/nieve_analysis/src/db/run.rs` (565 lines) | `run_entry`, `runtime_program`, `to_run_value`, `from_run_value` | delete the driver; **move** the public types out first (below) |
| Shared API types | same file | `RunValue`, `Host`, `RunLimits`, `RunError`, `AssertionReport` | move to a new module `db/host_api.rs` (phase 2), same public paths |
| Runtime lowering | `crates/nieve_analysis/src/semantic/resolve/evaluation.rs` (`compile_runtime_body` l.66, `host_forwarding_program` l.99, `runtime` flag l.917, use l.1030) | lowers checked bodies into evaluator programs | delete (phase 4) |
| Re-exports | `crates/nieve_analysis/src/db.rs:43`, `semantic/mod.rs:56-57`, `semantic/resolve.rs:15`, `crates/nieve_session/src/lib.rs:28`, `crates/nieve_embed/src/lib.rs:55` | the names above | keep the public names, change the source module |
| Preflight | `crates/nieve_analysis/src/db/host.rs` (`required_ops`, `declared_ops`, `missing_ops`) | uses `RunError` only, no evaluator | keep |
| Session API | `crates/nieve_session/src/run.rs`: `Snapshot::run`, `run_argv`, `run_vm`, `run_entry_vm` | `run` and `run_argv` call `db::run_entry` | make `run`/`run_argv` use the VM, delete `run_vm` |
| CLI run | `src/cli/run/mod.rs` (`--vm` l.86, `execute` l.380-420, 512 MiB thread, `run_expr`) | picks engine; big stack exists for interpreter recursion | default VM, `--vm` no-op then removed; drop the big stack if the VM does not need it |
| CLI task | `src/cli/task.rs:39` | `run_script(..., vm = false)` | follows the default |
| CLI test | `src/cli/test.rs:246` | `snapshot.run(...)`, `format_failure` reads `RunError::Assertion` | VM must produce the same reports |
| CLI host and args | `src/cli/run/sys_host.rs` (`Process`, the `sys` host), `cli_spec.rs`, `subcommands.rs` | `RunValue` in and out (`Host` impl) | unchanged API; values must convert both ways on the VM |
| Embedding | `crates/nieve_embed/src/lib.rs:257-277` (`Engine::call` -> `run_argv`), `examples/embed.rs`, `tests/engine.rs` | doc says "the tree interpreter nests calls as Rust recursion" | switch, fix the doc comment |
| VM crate | `crates/nieve_vm/src/{lib,chunk,run}.rs` | already the target; imports `RunValue`, `Host`, `RunError`, `RunLimits` from `nieve_analysis::db` | grows; imports from `db/host_api.rs` |
| HIR/IR | `crates/nieve_ir/src/{hir,ir}.rs`, `semantic/hir_lower.rs`, `db/hir.rs`, `Snapshot::function_hir` | the VM's only front end | grows (typed call targets) |
| Tests that run programs | `tests/cli.rs` (about 35 run/test invocations: `run_*` l.1564-1830, `test_*` l.1837-1920, host scripts l.1308-1390), `crates/nieve_session/src/host_tests.rs:515,544`, `crates/nieve_embed/tests/engine.rs`, `crates/nieve_vm/tests/differential.rs` | all go through `run`/`run_argv` | must pass on the VM with unchanged expectations |
| Examples used as run inputs | `examples/run/*.nv` (21), `examples/test/*.nv` and `examples/test/package`, `examples/host/**` | | the parity corpus (phase 1) |
| Corpus snapshot | `crates/nieve_session/src/snapshots/corpus.txt`, `corpus_tests.rs` | **analysis only**; it never runs programs. It records `nv::eval::*` diagnostics from the compile-time evaluator | unchanged unless the compile-time evaluator changes; bless anyway and review the diff |
| Compile-time evaluator callers (kept) | `db/evaluation.rs`, `db/reflection.rs`, `semantic/resolve/{annotation,derive,interpolation,evaluation}.rs`, `semantic/contracts/proof.rs`, `examples/semantics/eval/`, `tests/cli.rs:343` | comptime | preserve during runtime cutover, then migrate in phase 6 |
| Docs and generated | `docs/run.md:3`, `AGENTS.md:8,37`, `docs/architecture.md:49`, `docs/reference/host-operations.md`, `docs/reference/syntax/numeric.md:43`, `nieve.usage.kdl:95`, `man/man1/nieve.1:299`, `completions/`, `docs/reference/diagnostics.md` | say "tree evaluator/interpreter", document `--vm` | rewrite, regenerate |
| LSP, lint, docs crates, Neovim plugin | `crates/nieve_lsp`, `crates/nieve_lint`, `crates/nieve_docs`, `editors/nvim` | **none** (searched: no `run_entry`, `eval`, `nieve run` or `nieve test`); the plugin only starts `nieve lsp start` and `nieve docs` | none; `mise run nvim:test` is not needed |
| Benchmarks | `tasks.toml` `bench:incremental` | analysis latency only | add a run benchmark (phase 5) |

Host trait uses to preserve (all synchronous today, D3 says they will suspend later):
`Host::call(&CallableKey, Vec<RunValue>) -> Result<RunValue, String>` and
`Host::implemented_ops()`. Implementors: `Process` in `src/cli/run/sys_host.rs`,
`Recorder` in `crates/nieve_session/src/host_tests.rs` and `crates/nieve_embed/tests/engine.rs`,
the embed example. The VM parks on a host request and answers synchronously
(`nieve_vm/src/run.rs`); keep that shape. Do **not** build the `Progress` protocol here.

## Feature gap: what the interpreter does that the VM does not yet

Every row needs a step; "later" is not an answer. Rows are grouped by the PR that closes them
(see the stack plan). `P` = the PR that must close the row.

| # | Gap | Evidence | Concrete step | P |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Module scope**: only the entry module is compiled | `session/run.rs:189-196` | Compile the reachable closure from the entry across modules, packages and the bundled core library; collect from the checker's resolved calls, not by walking the module | 08 |
| 2 | **Call resolution by name**: overloads, same names in two modules, trait methods | `hir_lower.rs:374 call_info`, `run.rs short_name` | Put the resolved callable identity (`BodyKey` or a stable function id) in HIR `Call`; chunk names are `module::name#index`; delete `short_name` and the string matching | 08 |
| 3 | **Intrinsics**: 107 in the interpreter, 9 on the VM | `eval/intrinsic.rs` | Map every `Intrinsic` to a VM op or extension handler, in three groups: numeric (`Add/Subtract/Multiply/Divide/Equal/Less` for Int64, UInt64, UInt8, Float64; wrapping and checked; `Widen`, `IntegerFits`, `IntegerValue`, `Float32Value`, `Float64Value`; D5 range checks), text (`Concatenate`, string compare, `StringByteCount/CharCount/GraphemeCount/Lines/Split/Trim/Upper/Lower/Contains/StartsWith/EndsWith/IsEmpty`, char and grapheme and bytes helpers, `Decode*`, `Format*`, `Quote*`, `MarkdownEscape`, `EndsLine`, `IsPositional`, `Builder*`), and the rest (`Not`, `EqualBool`, `TypeTest`, `Throw`). Reflection and resource intrinsics (`Reflect*`, `FindResource`, `ReadResource`, `ModuleCodeObject`): first run `git grep` over the bundled library to see which runtime bodies can reach them; if none can, they stay compile-time only and a runtime reach is a lowering error with a clear diagnostic; if some can, lower them | 09, 10 |
| 4 | **Assertions and soft failures** (`nieve test`): `Assert`, `AssertEq`, `AssertNe`, `Check*`, `Fail`, `ExpectThrows` with condition text, left/right `Debug` text, equality diff `detail`, spans mapped to file coordinates; soft `check` failures collected and reported at the end | `db/run.rs:330-440` (`AssertionReport`), `src/cli/test.rs format_failure` | Lower to VM ops that raise a structured failure with the same fields; map back to `RunError::Assertion` with identical text; soft failures accumulate in the VM driver and are reported when the entry returns | 11 |
| 5 | **Interpolated strings** (HIR emits `Unsupported("interpolated string")`) | `hir_lower.rs:122`, planner fix in 009 | Lower the checker's desugared block (`Expr::InterpolationText` parts plus `StringBuilder` calls through `Display`) instead of the raw literal | 12 |
| 6 | **Typed literals, char, byte and bytes literals**, literal interpreters (`Kind::Literal`, `Expr::Char/Byte/Bytes/TypedText/TypedLiteral`); non-Int64 integer literals | HIR falls to `Unsupported("expression")` | Evaluate at lowering time with the compile-time evaluator and embed the constant in the chunk | 12 |
| 7 | **Maps** (`Expr::Collection entries: true`) and `RunValue::Map` both ways | `hir_lower.rs` lists only; `to_fuse_value` rejects `Map` | VM map value (D7), literal lowering, host conversion | 12 |
| 8 | **Records and enums by type**: record construction has `type_name: None`; variant tag is a bare name | `HirExprKind::Record`, `make_record` | Carry the declared type in HIR; keep `RunValue::Record{name}` and `Variant{name}` round-trips exact | 13 |
| 9 | **Enum values through host calls** (`fs_roundtrip`, `process_run`, `term_permissions` print `["File"]`): `to_fuse_value`/`from_fuse_value` do not convert variants returned from or passed to the host, and the VM prints arrays instead of variants | SKIP list; planner note in task 009 | Convert `RunValue::Variant`/`Record`/`Other` both directions using the declared types; the `Display` and `Debug` of an enum on the VM must equal the interpreter's. **This absorbs the host-enum-value item the planner had put in `vm/06`.** | 13 |
| 10 | **`match` and `if let` patterns**: the interpreter handles wildcard, binding, alias (`@`), literal, variant with fields and `..`; VM `HirPattern` covers a subset; `if let` (`Expr::If { pattern: Some }`) is not lowered | `hir_lower.rs lower_pattern`; `shapes`, `integer_overflow` skip | Complete HIR and IR patterns incl. alias and rest, guards, nested variants; `if let`; exhaustive tests per form | 13 |
| 11 | **`for` over lists** and over host iterators; `for` pattern other than a plain name (VM: `Unsupported("for pattern")`) | `greet` skip; `check_resolves_for_over_a_suspending_host_iterator` in `tests/cli.rs` | Lower `for` to index loops with a `FuelCheck` back-edge; host iterator protocol stays synchronous | 12 |
| 12 | **Field assignment** (`Kind::Mutate` with a field place) and **`var` parameter write-back** (`Kind::WriteBack`) | `hir_lower.rs` only assigns to a bare name; `HirParam.mutable` is not written back | Lower place assignment (copy-on-write arrays and records); write `var` arguments back on return | 12 |
| 13 | **Default arguments** filled at the call site (`Expr::DefaultArgument` is skipped by HIR), and the `main` signature binding used by `echo`, `shebang_echo` | skip reason in the differential | Use the checker's resolved call to insert default argument expressions; diagnose `echo.nv` first, the cause may be argument projection rather than defaults | 12 |
| 14 | **`throws`, `try`, `Throw`**, `RunError::Thrown(message)`; `ThrownRange` records | `eval ErrorKind::Thrown`, `HirExprKind::Try` | Typed error edges end to end: a thrown value unwinds to the nearest `try`; uncaught becomes `RunError::Thrown` with the same message | 11 |
| 15 | **CLI projection programs**: `tool`, `deploy`, `nested`, `tasks_cmds` (subcommand enum `match`, `Option`/`Vec` binding, `cli::command` sugar) | skips | After rows 8, 10, 13 these should pass unchanged; any leftover is its own bug | 15 |
| 16 | **Option and Result variants end to end**, `checked_*` returning `Option` | `integer_overflow` skip | Option/Result are bundled enums; verify construction, `match`, methods | 13 |
| 17 | **Limits**: interpreter counts fuel per expression and per copied value (`ValueLimit`, "value size") with depth 16,384; VM counts `FuelCheck` at entry and back-edges and has its own depth | `RunLimits`, `copy_value` | Keep `RunLimits` and the exact messages (`the run exceeded its fuel/depth limit`). Tests: infinite loop, infinite recursion, a program that builds a huge string or list. Add a size cap in list and string growth intrinsics at the interpreter's threshold so `Limit("value size")` still exists; fuel counts differ by design, say so in the report | 14 |
| 18 | **Arithmetic failures**: overflow and divide by zero messages and spans (`Int.min / -1` already fixed in 009) | `RunError::Arithmetic` | Parity test per operator and width | 09 |
| 19 | **Lambdas**: executable on neither engine today | `unsupported_lambda.nv` | Not parity. The VM keeps failing with the same `Unsupported` diagnostic, exit code and text (frozen in the golden); executing lambdas is a feature for a follow-up task | n/a |
| 20 | **Error text and spans**: `RunError::Unsupported` prints "the interpreter cannot run yet"; `--json-errors` output (`tests/cli.rs:1769`) | `db/run.rs Display` | Reword to "the VM cannot run yet"; update the expectation and the golden once, in one PR | 16 |
| 21 | **Non-deterministic example** `time_random.nv` (`now()`, `monotonic()`) | skip | Add `examples/run/random_seeded.nv` (`seed`, `int`, `float`, a `monotonic()` ordering check, a `now()` greater-than check) with deterministic output for the golden; keep `time_random.nv` as a smoke run asserting exit 0 and the line shape | 15 |
| 22 | **`unsupported_lambda` and other expected-failure programs** | | Their golden holds the failure (stderr and status) | 17 |

Anything the worker finds that is not in this table gets a row in the report and a step, not a skip.

## Lane, worktree and branches
- Lane `vm`. Worktree `../nieve-vm/`, recreated from a fresh `origin/main` (the local branches there
  are stale). Do not touch `nieve/`.
- Branch prefix `vm/07` upward. `vm/06-progress` (suspending host calls, request ids, chunk cache)
  stays **reserved for the Progress task** and is not part of this one. This task absorbs only the
  host enum value conversion from the old `vm/06` plan (row 9). The Progress task builds on top of
  this stack, so keep the host-call boundary in one place (`nieve_vm/src/run.rs`).
- One `gh stack` of small drafts, bottom to top (the `P` column above):

| Branch | Content |
| :--- | :--- |
| `vm/07-parity-ledger` | Parity harness over all runnable programs, SKIP ledger with row numbers, `random_seeded.nv` |
| `vm/08-typed-calls` | Rows 1, 2: resolved call targets in HIR, reachable closure across modules and the core library |
| `vm/09-intrinsics-numeric` | Rows 3 (numeric), 18 |
| `vm/10-intrinsics-text` | Row 3 (text, builder, format, char, bytes) |
| `vm/11-errors-and-asserts` | Rows 4, 14 |
| `vm/12-syntax-gaps` | Rows 5, 6, 7, 11, 12, 13 |
| `vm/13-values-and-patterns` | Rows 8, 9, 10, 16 |
| `vm/14-limits` | Row 17 |
| `vm/15-parity-green` | Rows 15, 21: SKIP list empty except row 19 |
| `vm/16-switch-callers` | Phase 2 |
| `vm/17-golden` | Phase 3 |
| `vm/18-delete-tree` | Phase 4 code |
| `vm/19-docs-generated` | Phase 4 docs and generated files |

Split a branch further if a PR passes about 800 changed lines excluding snapshots. Open every PR as
a draft, never mark ready, never merge (see `PROTOCOL.md`). Rebase onto `main` when the planner
merges the lower PRs; force-push with `--force-with-lease` only your own branches.

## Phases and acceptance criteria

### Phase 1: VM parity (branches 07 to 15)
Keep the differential test as the oracle. Replace its SKIP list with a ledger that names the row
number of each gap, and extend it from `examples/run` to every runnable program:
`examples/run/*.nv`, `examples/test/**` (through `nieve test`), `examples/host/**` as driven by
`tests/cli.rs` and `nieve_embed/tests/engine.rs`, and the bundled library's own `#[test]`s if any.
Discover candidates with a script (files that check clean and declare `main` or `#[test]`) and
list the result in the report.

Acceptance:
- All rows 1 to 18 and 21 are closed, with a unit or program test per row.
- Every program in the inventory runs on both engines and agrees on stdout, stderr and exit
  status. The SKIP list holds only `unsupported_lambda.nv` (row 19), and both engines fail it the
  same way.
- `nieve test examples/test` produces identical output on both engines (text and `--format json`,
  ignoring timing lines).
- A chunk-dump snapshot (`crates/nieve_vm/tests/chunk_snapshots.rs`) exists for each new construct.
- No lowering path silently drops anything: unsupported constructs still fail with a diagnostic
  that names the construct and its span.
- Gate green on every branch.

### Phase 2: switch every caller (branch 16)
- `Snapshot::run` and `run_argv` run on the VM (they keep their signatures). `run_vm` goes.
  The interpreter stays reachable only through a **hidden** `Snapshot::run_tree` and a hidden CLI
  flag `--tree` (`hide=true` in the usage spec, not in the man page), used only by the oracle
  until phase 4.
- `nieve run` defaults to the VM. `--vm` stays accepted as a no-op for one PR (documented as
  deprecated, no warning noise on stdout), then phase 4 removes it. `nieve test`, `nieve task`,
  `nieve run -e` and `nieve_embed::Engine::call` all use the new default.
- Move `RunValue`, `Host`, `RunLimits`, `RunError`, `AssertionReport` to `db/host_api.rs`; public
  paths (`nieve_session::RunValue`, `nieve_embed::RunValue`, ...) do not change.
- Remove the 512 MiB run thread only if a deep-recursion test (1e5 frames, below the depth limit
  semantics you chose in row 17) passes on a default 2 MiB thread; otherwise keep it and say why.
- Acceptance: the whole existing test-suite passes with no expectation changed except the
  `Unsupported` wording (row 20), and the differential still passes.

### Phase 3: freeze the oracle as golden files (branch 17)
Capture from the **tree interpreter** (`--tree`) before it is deleted.
- Add `tests/golden/run/<program>.{stdout,stderr,status}` (plus `<program>.args` when the test passes
  arguments) for every program in the inventory, and `tests/golden/test/<target>.txt` for
  `nieve test` runs (text and JSON). One test, `tests/golden.rs`, runs the real binary on the VM and
  compares. `NIEVE_BLESS_GOLDEN=1` rewrites the files; the capture mode for this phase runs
  `--tree`, and the PR description says so.
- Include the failure cases: `divide_by_zero`, `integer_overflow`, `missing_host_op` (exit 69),
  `missing_signal`, `unsupported_lambda`, `exit_status`, a fuel-limit program, a depth-limit
  program, and `--json-errors`.
- Replace the differential test with the golden test. Keep `nieve_vm/tests/chunk_snapshots.rs`.
- Acceptance: VM output equals the golden for every file; no golden changed between capture and the
  final phase-3 commit except through the bless flag, and the PR lists each changed file; a
  reviewer can rerun `--tree` against the VM once more with the commands noted in the report.

### Phase 5 (measure here, before phase 4 merges): performance
The baseline only exists while the interpreter exists, so run this at the phase-3 tip.
- Add `mise run bench:run` (new entry in `tasks.toml`): builds `--release` and times, 30 runs each,
  median and spread, on a quiet machine:
  1. `examples/run/fizzbuzz.nv` cold (end to end: analysis plus run);
  2. a compute loop (new `examples/bench/loop.nv`: a tight `while` over 10 million adds, under the
     fuel limit; and a recursion benchmark `fib(30)`);
  3. `nieve test examples/test`;
  4. `cargo test --release --workspace` wall time.
  Separate **run phase only** from analysis if you can (a timing line behind an env var such as
  `NIEVE_TIMINGS=1`, removed or kept hidden, your call; say which).
- Compare `--tree` and the VM on the same build. **Budget: the VM may be at most 3 percent slower
  than the tree interpreter on each item, or faster.** The VM pays an extra HIR -> IR -> chunk
  lowering per run; if cold `hello.nv` is slower than 3 percent, make the lowering lazy per reachable
  function or cache it, then measure again. Do not weaken the correctness work to meet the budget.
- Record all medians in the report as a table (item, tree ms, VM ms, change percent). If any item
  is over budget after a reasonable fix, stop and ask the planner instead of merging phase 4.

### Phase 4: delete (branches 18, 19)
Only after phases 1 to 3 and the measurement are accepted by the planner.
- Delete: `db/run.rs` (what is left after the type move), `compile_runtime_body`,
  `host_forwarding_program`, the `Lowering.runtime` flag and its branches, `evaluate_with_host`,
  `Limits`, `HostCall`, `Kind::Host`, `SoftFailure` and the evaluator's assertion plumbing that only
  the runtime used, `Snapshot::run_tree`, the `--tree` and `--vm` flags, the tree-side oracle in
  tests, and every dead `#[allow(dead_code)]` the removal exposes. Use compiler errors and
  `dead_code` warnings as the checklist; do not leave code "in case".
- Intrinsics only the runtime used (the `Assert*` family, `Check*`, `Fail`, `ExpectThrows`, text
  helpers used by runtime bodies): keep if compile-time code reaches them; if only the VM table needs
  them, move the semantics into the VM and delete the evaluator side. Say which in the report.
- Docs: rewrite `docs/run.md` (line 3), `AGENTS.md` (lines 8 and 37), `docs/architecture.md`
  (line 49), `docs/embedding.md`, the doc comment at `nieve_embed/src/lib.rs:257`,
  `docs/reference/host-operations.md`, and `docs/reference/syntax/numeric.md:43` so that they describe the
  VM as the engine and the evaluator as compile-time only. `git grep -n -i "tree interpreter\|tree
  evaluator\|minimal interpreter"` must return nothing.
- Regenerate: `nieve.usage.kdl` and the man page (`--vm` gone), completions, `docs/reference/diagnostics.md`,
  and the corpus snapshot with `NIEVE_BLESS=1 cargo test -p nieve_session corpus`; review the diff and
  explain every changed line in the PR.
- Acceptance: workspace builds with no warnings, the golden test passes, `git grep` guard clean,
  gate green. Binary size and build time before and after in the report (informational).

### Phase 6. Compile-time evaluation on the same VM

Append drafts above `vm/19-docs-generated` in this stack. Keep the existing runtime checks.
Start with a real attribute and a runtime entry calling the same annotated string formatter.
Exercise overload selection, a mutable builder and a returned string. Verify equal output and
that an unsaved edit changes the value seen by the checker.

- Check the body of a `#[meta::comptime]` declaration and its reachable helpers. Permit verified
  ordinary helpers within the package. Across package boundaries require an explicit comptime
  promise for called helpers. Diagnose an ineligible operation at the call with the dependency
  on the marked declaration visible. A marked helper remains callable at runtime.
- Check supplied arguments and omitted defaults in the caller's phase. Cover a runtime-only
  default with both an explicit constant argument and an omitted argument.
- Use bounded execution for comptime and retain the existing fuel, nesting and value-size
  protections and diagnostic spans. Allow local mutation and typed throws. Surface an uncaught
  throw at the compile-time use. Runtime retains its own limits, host operations and grants.
- Give compile-time reflection and declared resource queries tracked inputs from the current
  compiler snapshot. Exercise derive after an unsaved field rename. Exclude runtime host
  callbacks, suspension, arbitrary filesystem access and clock reads from this environment.
- Materialize constants as durable values, including supported aggregates recursively. Diagnose
  a non-materializable member at the relevant field. Compiler metadata follows its existing
  snapshot and dependency rules.
- Migrate constants, attributes, typed literals, interpolation, reflection, derive and other
  evaluator callers. Compare values and diagnostics against the old path during migration.
  Remove tree execution and fallbacks after parity. Shared primitive operations use one
  implementation. Retain compiler-owned checking, reflection data and diagnostics.
- Exercise normal check, editor, run, test and embedding paths. Run the incremental benchmark
  on the analysis changes and apply the existing 3 percent budget. Record results in report 018.

## Merge gate (per branch)
- `cargo fmt --check`
- `cargo clippy --workspace --all-targets -- -D warnings`
- `cargo test --workspace` (the differential and parity tests are part of it)
- `rumdl check` on changed Markdown, MD013 at 100
- Regenerated files when touched: `nieve.usage.kdl`, `man/man1/nieve.1`, `completions/`,
  `docs/reference/diagnostics.md`, and `NIEVE_BLESS=1 cargo test -p nieve_session corpus`
- `mise run nvim:test`: not needed (the plugin does not run programs); run it only if a branch
  touches `editors/`, the grammar or queries
- The 8,000-function benchmark only if a branch touches the checker, resolver or salsa queries
  (HIR lowering in `semantic/hir_lower.rs` and `db/hir.rs` is on the analysis side; if you add a
  query, run `mise run bench:incremental` and report numbers within 3 percent)

Run the gate on each head with real exit codes, and keep logs in the worktree as 009 did.

## Out of scope
- The `Progress` protocol, request ids, snapshots and the chunk cache (`vm/06-progress`); tasks and
  async (`async/`); JIT tiers; the shell; executing lambdas (row 19); the grammar and strings work;
  new library methods or host operations.
- Changing observable behaviour. If the interpreter has a bug, copy the behaviour, record it in the
  report, and fix it in a later task.

## Risks and how to handle them
- **Behaviour drift.** Mitigation: parity ledger in phase 1, goldens in phase 3 captured from the
  interpreter, and no golden edits without an explanation in the PR.
- **Error messages and spans.** Assertion reports map spans from item-relative to file coordinates
  (`to_file` in `db/run.rs`). Keep span data on IR ops and test it through `nieve test` output with
  line and column. `--json-errors` shape must not change.
- **Fuel and depth semantics.** Counts differ (per expression vs per entry and back-edge). Only the
  limit message and the exit code are contract. Test infinite loops, infinite recursion and big
  values on a default thread. Confirm `FuelCheck` cannot be skipped by a loop form (`while`, `for`,
  recursion through function values).
- **Host call parking.** Host calls park and resume through `request_halt`. Check nested host calls
  from inside `for`, `match` arms and `try`; a thrown host error must unwind exactly like a Nieve
  throw. Keep the single boundary in `nieve_vm/src/run.rs` so the Progress task can replace it.
- **Value representation.** The VM encodes records and variants as arrays with string tags
  (`make_record`, `make_variant`). That is fragile for equality and `Display`. Decide the
  representation once in phase 1 (typed tag plus owner type), snapshot it, and do not change it later.
- **Concurrent lanes.** The lib, run, req and tools lanes keep adding library code and host operations
  that run on the interpreter. Rebase often; every new runnable example you meet becomes part of the
  parity corpus. Tell the planner in the report if a merged PR adds runtime behaviour the VM cannot run.
- **Performance regression.** Lowering cost per run (phase 5 handles it).
- **Compile-time evaluator entanglement.** Deleting runtime-only evaluator code can break comptime
  tests (`examples/semantics/eval`, `nv::eval::*`). Delete in small steps and run the full gate.

## Done when
- Runtime and compile-time drafts form one stack on `origin/main`, each with the gate green,
  and the planner can merge bottom-up.
- `nieve run`, `nieve test`, `nieve_embed` and the session API run on the VM only; no
  `--vm`, `--tree`, `run_vm`, `run_tree`, `db/run.rs` or runtime lowering remains.
- The checker executes compile-time Nieve on FuseVM and the tree evaluator is removed. Phase 6
  has passing tests for eligibility, authority, budgets, diagnostics and incremental edits.
- Golden tests cover every program in the inventory and pass.
- `reports/018-remove-tree-interpreter.md` is written and the task status line says `reported`.

## The report
Write `notes/content/handoff/reports/018-remove-tree-interpreter.md` with the template in
`PROTOCOL.md` and, in addition:
- the stack: branches, tips, PR numbers and the stack URL;
- the parity inventory: every program, which engine matched, and the final SKIP list;
- the closed feature-gap rows (number, branch, test name) and any new rows you added;
- the golden file list and how they were captured (`--tree`, sha of the capture);
- the performance table from phase 5 with machine, load and run counts;
- the checks per head with real exit codes and test counts;
- the `git grep` guard output and the list of deleted files and lines removed;
- decisions you made (value representation, size cap, thread stack) and open questions, which you
  also copy to `QUESTIONS.md`.
Add a `LOG.md` line as usual. `next: stop`.

## Review notes

Dec 14 (planner): **Accept.** Tip `200e800` (#245) gate verified from
`_gate-018/37-restacked-status.log` (fmt/clippy/test = 0) and the restacked test log
(7,992 passed, 5 ignored, 0 failed). Production grep is clean for `struct Evaluator`,
`evaluate_with_programs`, `--tree`, `--vm`, `run_tree`, `run_vm`; `db/run.rs` is gone;
compile-time `evaluate` routes to FuseVM. Owner decisions in `QUESTIONS.md` cover the
benchmark gaps and embedding parity scope. Notes only:

- Absolute `bench:incremental` guard (~286 ms) still fails on tip and pre-cutover; relative
  cold-check budget met (−3.13%). Recalibrate the absolute guard separately.
- FuseVM still flakes under parallel jobs; serial retries are green (same class as #209).
- `routes.nv` remains unsupported by design for this task.
- AGENTS/`docs/run.md` still say "compile-time evaluator" for the analysis module that now
  runs on FuseVM — naming drift, not a behavior bug.
- `origin/main` moved to `0e94695` (CI/highlight only); dry merge is conflict-free. Rebase
  the stack onto current main before marking ready and merging #213–#245.

Dec 14 (planner): **Merged.** Rebased stack #215 onto `0e94695`, marked #213–#245 ready,
`gh stack merge 215 --merge --yes` → `ea858bf` at 6:04 PM Managua. Every branch tip is an
ancestor of `origin/main`. Task status `merged`.
