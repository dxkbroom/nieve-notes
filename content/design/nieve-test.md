---
title: nieve test
summary: Proposal for nieve test. Tests as attributed functions in inline or *_test.nv files, discovery and filters, parallel files and declared order, timeouts and retries through cancellation, assert and expect style assertions with snapshots, Vitest-style reporters, pytest-style fixtures with scopes and parametrization, a standard fixture set (capture, tmp, sandboxed fs, env, cwd, stdin, clock, rng, subprocess, logs) built on requirements and grants, config in nieve.jsonc, usage-spec CLI, and a PR plan.
status: proposal
order: 60
updated: 2026-12-10
---

> **Status.** A proposal, pending review. It builds on [Requirements](/notes/requirements) (fixtures
> substitute requirements and are torn down through `resource_scope`), [Async](/notes/async-concurrency)
> (each test is a `tasks { }` scope, timeouts are cancellation, the clock is a host capability),
> [Host operations](/notes/host-operations) (a test run is a host that grants little), [nieve run](/notes/nieve-run)
> (the CLI is projected to a usage spec) and [nieve.jsonc](/notes/nieve-json) (the `test` section).
> Nothing here runs yet: the Nieve repo has no test runner, and `nieve run` is still an MVP
> ([#153](https://github.com/dxkbroom/nieve/pull/153)). Snippets marked **checked** pass today's
> `nieve check` against a stub `nv::test` host package (the attributes, assertion functions and standard
> fixture types, declared as bodyless items, kept in `runtime-kb-checks/host/test/`); the rest are design.

## The short version

- **A test is a function with `#[test]`.** Inline next to the code, or in `*_test.nv` files. No new
  keyword; a Zig-style `test "name" { }` block can come later as sugar for the same attribute.
- **Output is Vitest's**: one line per file as it finishes, a tree for files with failures, `- Expected` / `+ Received`
  diffs with a code frame, and the `Test Files / Tests / Start at / Duration` summary.
- **Fixtures are pytest's**: a test asks for a fixture by naming it as a parameter. Scopes are
  test, file, package and session; teardown is reverse order; fixtures can depend on fixtures, be
  automatic, be overridden and be parametrized.
- **A fixture can substitute a requirement.** The standard ones are ambient capabilities made
  visible: `capture` takes over stdout and stderr, `tmp` and `sandbox` take over the filesystem, `env`
  the environment, `clock` time, `procs` subprocesses. Code under test is unchanged and cannot tell, and
  because requirements are per task there is no global state for parallel tests to fight over.
- **Tests run with small grants.** A test run reads the project and writes only to fixture
  directories; anything else is a `Cause::Denied` failure, never a surprise on the real disk.
- **Parallel by file, declared order inside a file, deterministic.** A seed is printed whenever
  order or randomness could matter.

## What the others do, and what Nieve takes

| | Rust (`cargo test`, nextest) | Zig (`zig test`) | bun test | Vitest | pytest |
| --- | --- | --- | --- | --- | --- |
| Declare | `#[test]` fn, `#[should_panic]`, `#[ignore]` | `test "name" { }` block anywhere | `test()`, `describe()` | same, plus `test.extend` | `test_*` functions in `test_*.py` |
| Placement | inline `mod tests`, `tests/` crates, doctests | any file reachable from the root | `*.test.ts`, `*_test.ts` | `*.test.ts` globs | `test_*.py`, `conftest.py` |
| Select | substring of the path, `--exact`, `--skip` | `--test-filter` | patterns, `-t <regex>` | patterns, `-t`, `file:line` | `-k`, `::node::id`, `--lf` |
| Parallelism | threads per process; nextest: a process per test | single thread | `--parallel` workers, `--concurrent` | worker per file, `test.concurrent` | xdist plugin |
| Timeouts, retries | nextest `slow-timeout`, `retries` | none built in | `--timeout`, `--retry` | `testTimeout`, `retry` | plugins |
| Assertions | `assert!`, `assert_eq!` | `std.testing.expect*` | Jest `expect` | `expect` + soft + snapshots | plain `assert` with rewriting |
| Fixtures | none (`rstest` crate); RAII | `std.testing.allocator`, `tmpDir` | hooks (`beforeEach`) | `test.extend` builder, scopes, `auto` | `@pytest.fixture`, by name, five scopes |
| Output | `test x ... ok` lines; nextest per-test status | summary only | per-test ✓/✗ | per-file ✓ ❯ lines, tree on failure, diffs | dots, `-v`, captured sections |

What Nieve takes from each, concretely:

- **Rust**: `#[test]` on an ordinary function, tests that return errors instead of panicking, inline tests next to
  the code, doctests, `--list`, substring filters with `--exact`, and nextest's idea that a slow or flaky test is
  data (slow threshold, retries reported as flaky).
- **Zig**: tests are part of the language, anywhere; allocation leaks fail a test (Nieve's analogue:
  a task or a resource still alive at the end of a test fails it); `error.SkipZigTest` becomes
  `ctx.skip(reason)`; `std.testing.tmpDir` becomes the `tmp` fixture.
- **bun test**: speed and flags (`--timeout`, `--bail`, `--retry`, `--randomize --seed`, `--shard`, `--changed`, `--only-failures`, `-u`),
  `test.each`, shard balancing by recorded timings.
- **Vitest**: the output (below), watch mode with a dependency graph and interactive keys,
  `file:line` selection, soft assertions, inline snapshots, reporters by name, the `signal` that is
  aborted on timeout and Ctrl+C, test context with `skip` and `annotate`, and `onCleanup` once per fixture.
- **pytest**: fixtures by parameter name, scopes and the instantiation-order rules (higher scope first,
  then autouse, then dependencies), `yield`-style teardown (here `using`), parametrization, overriding at
  module level, and the built-in set: `capsys`, `tmp_path`, `monkeypatch`, `caplog`, `request`.

Where Nieve deliberately differs: no `conftest`-style discovery by directory (fixture modules are imported or
listed in config), no magic names beyond the bundled fixtures, and fixture names are checked at
check time (a misspelled or cyclic fixture is a diagnostic, not a runtime error).

## Declaring tests

```nieve title=parser_test.nv
#![scope::import(nv::test, members: [test, each, assert, assert_eq, expect_throws])]

pub struct ParseError { offset: Int }

function parse_port(_ text: String) -> Int throws ParseError { 8080 }

#[test]
function parses_a_port() -> Unit {
    assert_eq(parse_port("8080"), 8080);
}

#[test(name: "rejects garbage", timeout: 500)]
function rejects_garbage() -> Unit {
    let err = expect_throws { parse_port("x") };      // returns the ParseError for further checks
    assert_eq(err.offset, 0);
}

#[test(skip: "needs a tty")]
function interactive() -> Unit { }

#[test(fails: true)]                                  // known bug: must fail, or the test fails
function known_bug() -> Unit { assert_eq(parse_port(""), 0); }

pub struct PortCase { input: String, expected: Int }

function port_cases() -> Vec<PortCase> {
    [PortCase(input: "80", expected: 80), PortCase(input: "0", expected: 0)]
}

#[test]
#[each(port_cases)]                                   // one test per case; fields bind by name
function parses_ports(input: String, expected: Int) -> Unit throws ParseError {
    assert_eq(parse_port(input), expected);
}
```

**Checked** against the stub. Notes:

- `#[test]` takes labeled options, one attribute for everything: `name:` (display name; the function name is the
  id), `group:` (a label path such as `"strings > escapes"` shown as a nested suite), `skip: "reason"`,
  `todo:`, `only:`, `fails:` (expected to fail, Vitest's `test.fails`), `concurrent:`, `retry:` and `timeout:` (the
  stub uses milliseconds as an `Int`; the real form is a `Duration` value, see Open points).
- **A test may take parameters.** They are fixtures or case fields (below). A test with no parameters
  is the common case.
- **A test may `throws` and may suspend.** An error that escapes is a failure whose report is the
  rendered `Report` (Rust's `Result`-returning tests). A test that is not `#[test(fails: true)]` and
  throws a typed error is a failure; one that is cancelled is a timeout.
- **A test is a `tasks { }` scope.** The runner calls it inside a fresh `tasks` scope with its own
  requirement environment. Tasks the test spawned are awaited when the body returns, a task that
  outlives the test's timeout is cancelled, and a task or `using` resource still open at the end is reported
  (Zig's leak check, kotlinx `runTest`'s unfinished-coroutine check).
- **No new keyword.** `test` is an attribute name, not reserved, so existing code keeps working. A
  `test "adds two numbers" { }` form (Zig) would need grammar and can be added as sugar for a
  generated `#[test(name: "adds two numbers")]` function.
- **Tests are tooling, not program.** `#[test]` functions are not part of `nieve run` or `.nvc` chunks unless
  the package is built for tests; the checker checks them always.

### File placement

| Where | What it sees | Use |
| --- | --- | --- |
| `#[test]` in any source module | private items of that module (Rust's inline `mod tests`, Zig) | small unit tests beside the code |
| `foo_test.nv` beside `foo.nv` with `#![test::for(foo)]` | the same private items (Go's same-package `_test.go`) | many tests, keep the source file short |
| `foo_test.nv` without it, or anything under `tests/` | only `pub` items, like a user of the package (Rust's `tests/`) | integration tests, entry points through `cli` |
| `nieve` code fences in documentation (`#[meta::doc]`) | the documented item's public API | `nieve test --doc` (Rust doctests); this knowledge base's snippets are checked the same way |

Default discovery globs (`test.include`): `**/*_test.nv`, `tests/**/*.nv` plus inline tests found in
every module the file set loads. `#[test]` in a file that no glob reaches is still found, because
discovery is by attribute, not by name: the glob only adds files that hold nothing but tests.

### Names and ids

An id is `<file>::<group path>::<function>` (`src/parser_test.nv::strings::escapes_decode`), stable across
runs and unique, which is what `-t`, `--list`, `--rerun`, JSON output and editor integrations use. The
reporter prints the display name when there is one and the function name otherwise, verbatim
(Rust and pytest do this; Vitest prints whatever string you gave). Case tests append the case
label (`parses_ports[80]`).

## Discovery and running

```text title=terminal
nieve test                          # everything the config selects
nieve test parser strings           # files whose path contains "parser" or "strings"
nieve test src/parser_test.nv:15    # the test containing line 15 (editor "run this test")
nieve test -t 'escape|quote'        # tests whose name or id matches the regex
nieve test --list                   # print ids, run nothing (--format json for tools)
nieve test --watch                  # rerun what a change can affect
nieve test --changed main           # only tests affected by changes since main
nieve test --bail=3 --retry=2 --timeout=2s --jobs=4 --randomize --seed=7 --shard=2/4
```

- **Selection.** Positional arguments filter files by path substring (bun and Vitest do this;
  Rust filters test names, which Nieve spells `-t`). `file:line` picks one test. `--exact` makes `-t`
  match whole ids. `--only` honors `only:`; `only:` left in a committed file is a lint, and fails under
  `--ci` (Vitest's `allowOnly`).
- **Files in parallel, tests in order.** Each file is one `Execution` (its own VM and heap), run on a thread
  pool of `--jobs` (default: cores). Inside a file tests run one after another in declaration order
  (Zig and Vitest order; Rust's alphabetical order hides dependencies on order less well).
  Module-level state is constants only, so tests in one VM cannot leak mutable globals into each
  other, and a fresh requirement environment per test means ambient state cannot leak either.
- **Concurrent tests.** `#[test(concurrent: true)]` or `--concurrent` runs a file's tests as sibling tasks of
  one scheduler. That is interleaving at suspension points, not threads, so it is deterministic for a
  given set of host answers and safe without locks; fixtures are per test, so they do not share.
- **Order.** `--randomize` shuffles files and tests with a seed (bun, Vitest `sequence.shuffle`); the seed is
  printed in the header whenever randomness is on and on any failure, and `--seed` replays it.
  `--shard=i/n` splits files across CI jobs, balanced by recorded durations (bun's `--timings`).
- **Timeouts are cancellation.** The default is 5 s per test (bun and Vitest). Hitting it cancels the
  test's scope: `defer` blocks and fixture teardown run, the report names the suspension point each task
  was parked on, and the fixture `ctx.signal` is aborted (Vitest's `signal`). A CPU loop is stopped by the
  fuel budget the compiler already inserts ([Async](/notes/async-concurrency#cancellation)); the report then
  says "exceeded its fuel budget" rather than "timed out".
- **Retries.** `--retry=N` or `retry:` reruns a failed test with fresh fixtures. A test that passes on
  a retry is reported as **flaky** (nextest, Vitest) and counted separately, so retries cannot hide a
  problem. Default 0.
- **Bail and failure policy.** `--bail[=N]` stops after N failures and cancels running tests (the test `signal`
  fires: "another test failed and bail is set"). Teardown always runs.
- **Exit status.** 0 all passed (flaky counts as pass with a warning, `--strict-flaky` fails it); 1 any test
  failed or timed out; 2 bad arguments; 69 a host operation the tests need is missing; 70 runner
  defect. No tests found is an error unless `--pass-with-no-tests` (bun).
- **Watch mode** reuses the semantic database's import graph: a changed file reruns the test files
  that import it (transitively), and changed fixtures rerun their users. Keys as in Vitest: `a` all,
  `f` failed only, `p` filter by path, `t` filter by name, `u` update snapshots, `r` rerun, `q` quit. The same
  graph drives `--changed`.

## Assertions

Two layers, because they do different jobs:

| Form | Fatal? | For |
| --- | --- | --- |
| `assert(cond)`, `assert_eq(actual, expected)`, `assert_ne` | yes | the checks a test cannot continue without |
| `check(cond)`, `check_eq(..)` | no: recorded, the test fails at the end | many independent checks in one test (Vitest `expect.soft`) |
| `expect_throws { body }` | yes | returns the typed error (pytest `raises`), checked: `let err = expect_throws { parse_port("x") }` |
| `expect(value).to_contain(x)`, `.to_be_close_to(..)`, `.not.to_equal(..)` | yes | a matcher library for Jest/Vitest users; later |
| `assert_snapshot(value)`, `assert_inline_snapshot(value, ..)` | yes | larger structured values |
| `ctx.skip(reason)`, `fail(message)` | yes | explicit outcomes |

- **`assert` reads the expression.** It is a compiler intrinsic, so on failure it can print the
  source and the value of each operand, which Rust's `assert!` cannot and pytest does by rewriting the AST.
  Operators are functions in Nieve, so `assert(less_than(count, 3))` is a call tree whose arguments are
  all visible (**checked**). The rendering:

```text title=failure
 FAIL  src/stats_test.nv > counts_are_small
Assertion failed: less_than(count, 3)
  count          5
  less_than(..)  false
 ❯ src/stats_test.nv:9:5
```

- **`assert_eq` needs `Eq` and `Debug`** (the Debug formatting from the strings stack, `str/03`), and prints the Vitest diff
  with `- Expected` and `+ Received`, strings diffed by line and then by character, collections by element.
- **Failures are values.** An assertion failure is not a typed error in the test's `throws` set and
  `try` does not catch it, like cancellation: a test cannot swallow its own failure by accident.
- **Snapshots.** `assert_snapshot(value)` compares the value's Debug (or `Display`, by option) text with an entry in
  `__snapshots__/<file>.snap`, keyed by test id and a counter. The inline form,
  `assert_inline_snapshot(value, #:md("…"))`, has its argument rewritten in place, using the same
  CST edit machinery as lint fixes and the formatter (`nieve fmt` leaves the literal alone). Modes: a
  missing snapshot is written locally and a failure under `--ci`; `-u` updates changed ones;
  obsolete entries are listed and removed by `-u`. Redactions (paths, timestamps, ids) are named in
  the call (`redact: [.Paths, .Durations]`).

## Output

The default reporter is Vitest's: files print as they finish, the live region shows running files,
failures are summarized after the run.

```text title=nieve test (default reporter, a failure)
 ✓ src/path_test.nv (6 tests) 4ms
 ✓ src/strings_test.nv (14 tests | 1 skipped) 21ms
 ❯ src/parser_test.nv (9 tests | 1 failed) 38ms
   ✓ parses_a_port
   × rejects garbage 3ms
   ↓ interactive
   ✓ parses_ports[80]
   ✓ parses_ports[0]

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/parser_test.nv > rejects garbage
Assertion failed: values are not equal

- Expected
+ Received

  ParseError {
-   offset: 0,
+   offset: 3,
  }

 ❯ src/parser_test.nv:15:5
     13│ function rejects_garbage() -> Unit {
     14│     let err = expect_throws { parse_port("x") };
     15│     assert_eq(err.offset, 0);
       │     ^
     16│ }

 Captured stdout
 parsing "x"

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯

 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 28 passed | 1 skipped (30)
   Start at  09:14:02
   Duration  1.31s (check 120ms, collect 40ms, tests 980ms, teardown 12ms)
```

- **Per-file line**: ✓ passed, ❯ has a failure, ↓ skipped, × failed, ○ todo; counts and duration. A
  file with a failure (or the only file) prints its tree, as Vitest does.
- **Captured output** (`print`, stderr) is held per test and shown only for failing tests, like Rust
  and pytest; `--show-output` shows everything, Vitest-style, and `--no-capture` streams it.
- **Other failure shapes** share the layout: a timeout names where each task was parked
  (`waiting on sys::fs::read_text("fixtures/a.txt")`), a denial names the operation and the grant
  (`denied: write /etc/hosts; this test may write under /tmp/nieve-test/r1/parses_a_file`), a
  teardown error is printed as "ERROR at teardown of tmp" (pytest) and counts as a failure.
- **Slow tests**: anything over `test.slow_threshold` (default 300 ms) is marked with its duration in
  the tree, as Vitest does with its slow-test threshold.
- **Summary** fields: `Test Files`, `Tests` (passed, failed, flaky, skipped, todo), `Start at`, `Duration` with
  phases (check, collect, tests, teardown), plus `Seed` when random and `Snapshots` when any were written
  or obsolete.

| Reporter | Output | Notes |
| --- | --- | --- |
| `default` | above | auto-selected on a terminal |
| `verbose` | every test on its own line with its full id | auto-selected when stdout is not a terminal |
| `tree` | the nested tree for every file | |
| `dot` | `.` per pass, `×` per failure | pytest/Vitest dots |
| `minimal` | failures and the summary only | for agents and long runs (bun's `--only-failures`) |
| `json` | a stable schema (`ids`, `status`, `duration`, `error` with spans`) to `--output-file` or stdout | editor and CI tooling; `--list --format json` for discovery |
| `junit`, `tap` | the formats CI systems read | |
| `github-actions` | `::error file=..,line=..::` annotations | added when `GITHUB_ACTIONS=true` |
| `hanging` | lists host requests and tasks still alive at exit | Vitest's hanging-process reporter |

`--reporter` repeats (`--reporter=default --reporter=junit --output-file=report.xml`); configuring
reporters replaces the default list, as in Vitest.

## Fixtures

A fixture is a function marked `#[fixture]`. A test (or another fixture) **requests it by naming it as a
parameter**; the checker resolves the name to a visible fixture and checks the type.

```nieve title=fixtures_test.nv
#![scope::import(nv::test, members: [test, fixture, assert_eq, check_eq])]
#![scope::import(nv::test, types: [Scope, TempDir, Capture, Env, Clock])]

pub struct Config { port: Int }

// A fixture is a function marked #[fixture]; its own parameters are other fixtures.
#[fixture(scope: .File)]
function config(tmp: TempDir) -> Config {
    tmp.write("app.conf", "port = 9000");
    Config(port: 9000)
}

#[fixture(auto: true)]                                // requested by every test in this file
function quiet_env(env: Env) -> Unit { env.set("NIEVE_LOG", "off"); }

#[test]
function reads_config(config: Config, tmp: TempDir, out: Capture, clock: Clock) -> Unit {
    clock.advance(1000);
    assert_eq(config.port, 9000);
    check_eq(out.stdout(), "");                       // soft: keeps going if it fails
    assert_eq(tmp.read("app.conf"), "port = 9000");
}
```

**Checked.** The rules, taken from pytest unless noted:

- **Resolution by name, checked statically.** `config: Config` must find a visible fixture named `config`
  returning `Config` (`nv::test::unknown_fixture`, `nv::test::fixture_type`). Visible means defined in the
  same file, imported, listed in the file's `#![test::fixtures(support::db)]` annotation, listed in
  `test.fixtures` of `nieve.jsonc` (session-wide, the explicit replacement for `conftest.py`), or bundled.
  Case fields (below) are checked first, then fixtures. Dependency cycles are `nv::test::fixture_cycle`
  at check time, where pytest finds them at run time.
- **Scopes**: `.Test` (default), `.File`, `.Package` (the directory and below), `.Session`. A fixture is created
  on first request and destroyed when its scope ends. A fixture may only depend on fixtures of the
  same or a wider scope (`nv::test::scope_mismatch`).
- **Instantiation order** (pytest's rules): wider scopes first, then `auto: true` fixtures, then
  the dependency order of what the test asks for. A fixture requested twice in one test is the same
  value.
- **Teardown is reverse order and always runs**, including on failure, timeout and cancellation. It
  is written with `using` (below), not with a second function, which is the `yield` of pytest and the
  `onCleanup` of Vitest unified with the language's own resource scope. A teardown error fails the
  test that owned the fixture (or the file, for a wider scope) without hiding the test's own failure.
- **Overriding** (module level, as pytest): a fixture with the same name in the test's own file or
  closer fixture module shadows the bundled or imported one, and must say so
  (`#[fixture(overrides: true)]`); an unmarked shadow is `nv::test::fixture_shadow`. A test can override
  by case: a case field named like a fixture wins.
- **Parametrization.** Two forms: a test with `#[each(cases)]` (pytest `parametrize`, Vitest `test.each`; **checked**
  above, a typed `Vec<Case>` from a function, so cases need no tuple or attribute-literal syntax), and a
  fixture with `#[fixture(params: backends)]`, which makes every test that uses it run once per value, with
  the value available as `ctx.param` (pytest's `request.param`). Case labels come from a `label` field or `Display`.
- **Introspection.** `ctx: TestContext` (pytest's `request`, Vitest's `task`) gives name, id, file, group,
  case, `param`, `skip(reason)`, `annotate(message)`, the cancellation `signal`, and `attach(name, bytes)` for
  artifacts the reporters link.

### Writing a fixture: teardown with using, substitution with provide

A fixture body runs inside a `resource_scope` owned by the fixture's scope, so `using` is the teardown
mechanism, and `scope.provide` is how it substitutes a requirement for the lifetime of that scope.
**Design only**, because `requires`, `using` and the unscoped provide are not in the language yet:

```nieve title=support/fixtures.nv (design)
#![scope::import(nv::test, members: [fixture])]
#![scope::import(nv::test, types: [Scope, FixtureScope, TempDir])]
#![scope::import(requirements, requirements: [logger])]

#[fixture(scope: .File)]
function database(tmp: TempDir, scope: FixtureScope) -> Database throws DatabaseError
requires resource_scope {
    let db = using(Database.open(tmp.path().join("test.db")), close: { $0.close() });
    scope.provide(primary_database, db);          // code under test sees this database
    db
}

#[fixture]
function logs(scope: FixtureScope) -> LogSink {
    let sink = LogSink();
    scope.provide(logger, sink.as_logger());      // code under test logs into the sink
    sink
}
```

- **The one new capability is an unscoped `provide`.** [Requirements](/notes/requirements) proposes the lexical
  `provide(r, v) { }`. A fixture needs the overlay to outlive its own function and last until teardown,
  so `FixtureScope.provide` sets a slot in the test task's environment and the runner restores it.
  The checker allows it only inside `#[fixture]` functions (`nv::test::provide_outside_fixture`). Child tasks
  inherit it like any other provided requirement.
- **Substituting is allowed, minting authority is not.** `#[requirement::host]` requirements (`filesystem`,
  `environment`) cannot be provided by guest code (`host_only`). Test fixtures may provide a host
  requirement only with a value **derived from the current one by attenuation** (`filesystem().confined(to: dir)`,
  `.read_only()`), or from the runner's own implementations of the standard fixtures. A fixture can make
  the world smaller or fake; it cannot widen what the test run was granted. This is the same rule as
  "a repo file can narrow authority, never widen it" in [nieve.jsonc](/notes/nieve-json#grants-and-trust).
- **Host fixtures.** An embedding exports fixtures as bodyless declarations in its host package
  (`#[fixture] pub function editor() -> TestEditor;`), implemented by the host's test harness, so a
  Rune editor test says `function inserts_text(editor: TestEditor)` and gets a headless editor, torn down by
  the host. The runner is a library (`nieve_test`) so hosts can build their own test binary.

## Standard fixtures

Bundled, available in every test file with no import. Each is a fixture value for the test to
inspect **and**, where noted, a substituted requirement for the code under test.

| Fixture | Type | Substitutes | What it gives | Models |
| --- | --- | --- | --- | --- |
| `ctx` | `TestContext` | | name, id, case, `param`, `skip`, `annotate`, `signal`, `attach` | pytest `request`, Vitest context |
| `capture` | `Capture` | `stdout`, `stderr` | `stdout()`, `stderr()`, `lines()`, `clear()`, `tee()`; sees `print` and `Cmd` output the code under test writes | pytest `capsys`, `capfd`, `capteesys` |
| `tmp` | `TempDir` | | a unique, empty directory per test (`path()`, `write`, `read`, `mkdir`, `tree()`), removed on pass and **kept on failure** with its path in the report (`--keep-tmp`) | pytest `tmp_path`, Zig `tmpDir` |
| `sandbox` | `Sandbox` | `filesystem`, `cwd` | `tmp` plus a **confined filesystem**: the code under test sees only this tree, relative paths resolve inside it, and a path outside is `FsError.Denied` (see below) | chroot-style fakes, pyfakefs |
| `data` | `DataDir` | | the `testdata/` folder next to the test file, **read-only** | Go `testdata`, Rust `CARGO_MANIFEST_DIR` |
| `mem_fs` | `MemFs` | `filesystem` | an in-memory filesystem the runner implements: fast, nothing on disk, same API | pyfakefs |
| `env` | `Env` | `environment` | `set`, `unset`, `clear`, `get`; restored at teardown, invisible to other tests | pytest `monkeypatch.setenv`, Vitest `stubEnv` |
| `cwd` | `Cwd` | `cwd` | the working directory used to resolve relative paths; `set(path)` | pytest `monkeypatch.chdir` |
| `stdin` | `Stdin` | `stdin` | `feed(text)`, `close()`; reading past the end is end of input | pytest `monkeypatch` + `StringIO` |
| `clock` | `Clock` | `clock` | virtual time: `now()`, `set(instant)`, `advance(duration)`, `run_until_idle()`; `sleep` and timeouts in the code under test wake when time is advanced | kotlinx `runTest`, Vitest fake timers |
| `rng` | `Rng` | `random` | a generator seeded from the run seed and the test id, so a failure replays | Hypothesis/proptest seed reporting |
| `procs` | `Procs` | `process` | stub or record subprocesses: `stub("git", ["rev-parse", "HEAD"], stdout: "abc\n")`, `calls()`, `allow_real(["git"])`; an unstubbed command fails the test | |
| `logs` | `LogSink` | `logger` | `records()`, `contains(..)` | pytest `caplog` |
| `cli` | `CliHarness` | `args`, `stdout`, `stderr`, `env` | `run(["ada", "--json"])` calls the package's `main` through the usage parser and returns `{ exit_code, stdout, stderr }`; `complete(["deploy", "-e", "st"])` returns completion candidates | testing the entry points of [nieve run](/notes/nieve-run) |
| `snapshot` | `Snapshots` | | options for the next snapshot (name, redactions, format) | Vitest `expect.getState` |

Defaults and rules:

- **Fixtures that substitute are inert until requested.** A test that never names `env` reads the
  real environment, within the test grants. `auto: true` in config
  (`test.auto_fixtures: ["clock", "rng"]`) makes any of them ambient for the whole project.
- **Per-task, not per-process.** Because a requirement is a per-task environment slot, `env.set`,
  `cwd.set` and `clock.advance` in one test cannot affect a parallel test. Rust tests in one process
  share `std::env` and the working directory, and a Vitest worker shares its `process.env`; this is
  the part Nieve can make impossible to get wrong.
- **`capture` vs the runner's capture.** The runner always captures a test's output for the report. The
  fixture is a nested view of the same stream the test can assert on; `tee()` lets it through too.
- **Virtual time.** With `clock` requested, `sleep` is a request the runner answers by advancing virtual time
  once every task is blocked on a timer (kotlinx `runTest` auto-advance), so a test of a retry loop with a
  30 s backoff takes microseconds and is deterministic. `clock.set_auto_advance(false)` makes it manual.
- **Random.** `rng` is seeded from `--seed`, so the whole run replays; the seed is printed on failure
  (`NIEVE_TEST_SEED=…`).

### Constrained folders: sandbox, data and grants

Tests have grants like any other run ([nieve run](/notes/nieve-run#grants-for-scripts), D3, D9):

- **The test grant ceiling** (`test.grants`, default `read: ["."]`, no write outside fixtures, no net, no
  `run`) is what `filesystem` allows when no fixture narrows it. Reading the project is fine; writing
  anywhere but a fixture directory is `Cause::Denied`, reported as a failure of that test with the operation
  and the grant, instead of a stray file in the repo.
- **`tmp` adds one grant**: read and write under its own directory, for this test. **`data` adds a
  read-only one.** Neither confines the code under test; they make paths available.
- **`sandbox` confines it.** It provides `filesystem().confined(to: dir)` and `cwd` `= dir`: every
  path the code under test uses is resolved inside the root. Two modes: `.Confined` (real paths, anything
  outside the root is denied; the default) and `.Rooted` (the root is `/`, so a program that writes
  `/etc/app.conf` writes `<tmp>/etc/app.conf` and cannot tell). Symlinks that leave the root are refused by
  the host, the same check as any grant.
- **Subprocesses and network** are denied by default in tests; `procs.allow_real([..])` and `#[test(grants: ..)]`
  widen them for one test up to the ceiling, never above it.

```nieve title=sandbox_test.nv (design)
#![scope::import(nv::test, members: [test, assert_eq])]
#![scope::import(nv::test, types: [Sandbox, Env, Capture])]
#![scope::import(app, members: [run_install])]

#[test]
function install_writes_only_inside_the_prefix(sandbox: Sandbox, env: Env, capture: Capture) -> Unit {
    env.set("PREFIX", "/usr/local");                 // really <tmp>/usr/local, in .Rooted mode
    run_install(["--yes"]);                          // reads and writes through the filesystem requirement
    assert_eq(sandbox.read("usr/local/bin/tool"), "#!tool");
    assert_eq(capture.stdout(), "installed tool\n");
}
```

## Configuration

The `test` section of [nieve.jsonc](/notes/nieve-json), with every key optional:

```jsonc title=nieve.jsonc
{
  "test": {
    "include": ["**/*_test.nv", "tests/**/*.nv"],   // files that only hold tests; inline #[test] is always found
    "exclude": ["tests/fixtures/**"],
    "timeout": "5s",                  // per test; #[test(timeout:)] overrides
    "slow_threshold": "300ms",
    "retries": 0,
    "bail": 0,                        // 0 = off
    "jobs": "auto",                   // files in parallel
    "order": "declared",              // "declared" | "random"
    "seed": null,                     // fixed seed for random order and the rng fixture
    "reporters": ["default"],         // or [["junit", { "output_file": "report.xml" }]]
    "show_output": "failed",          // "failed" | "all" | "none"
    "fixtures": ["tests/support/fixtures.nv"],   // session-wide fixture modules (the explicit conftest)
    "auto_fixtures": [],              // standard fixtures that are always on, e.g. ["rng"]
    "grants": { "read": ["."], "write": [], "run": [], "net": [], "env": ["*"] },   // a ceiling
    "env": { "inherit": "all", "set": { "NIEVE_LOG": "off" } },   // "inherit": "all" | "none" | ["PATH", "HOME"]
    "tmp": { "dir": null, "keep": "failed" },    // "never" | "failed" | "always"
    "snapshots": { "dir": "__snapshots__", "update": "new" },   // "new" | "all" | "none" (CI)
    "ci": "auto",                     // true under CI=1: no .only, no new snapshots, no watch
    "watch": { "ignore": ["target/**"] }
  },
  "overrides": [
    { "include": ["tests/slow/**"], "test": { "timeout": "30s", "retries": 1 } }
  ]
}
```

Durations are strings (`"250ms"`, `"5s"`) validated by the schema; `overrides` apply per file glob like every
other section. The `render:schema` task includes this section, and the fixture names accepted by
`auto_fixtures` come from the bundled fixture list, so `jsonls` completes them.

## CLI and usage-spec

`nieve test` is a command of the `nieve` CLI, so it is in `nieve.usage.kdl` like the others, and the shell completes
it ([Shell language](/notes/shell-language#completion)). Test ids are a dynamic completer: `nieve test <TAB>`
runs `nieve test --list --format ids` against the cached database.

```kdl title=nieve.usage.kdl (excerpt, proposed)
cmd "test" help="Run tests" {
    arg "[filter]..." help="Files whose path contains a filter, or file:line" {
        complete run="nieve test --list --format ids {{words}}"
    }
    flag "-t --test-name-pattern <regex>" help="Only tests whose id matches"
    flag "--exact" help="Match --test-name-pattern against whole ids"
    flag "--list" help="Print test ids and exit"
    flag "-w --watch"
    flag "--changed [ref]" help="Only tests affected by changes since a ref"
    flag "--bail [n]" help="Stop after n failures" default="1"
    flag "--retry <n>" help="Rerun failures; passes on retry are flaky"
    flag "--timeout <duration>" help="Per-test timeout" default="5s"
    flag "-j --jobs <n>" help="Files in parallel"
    flag "--concurrent" help="Run tests of a file as concurrent tasks"
    flag "--randomize" help="Shuffle files and tests"
    flag "--seed <n>" help="Seed for --randomize and the rng fixture"
    flag "--shard <i/n>" help="Run one slice of the files"
    flag "--only" help="Run only tests marked only"
    flag "--reporter <name>" var=#true { choices "default" "verbose" "tree" "dot" "minimal" "json" "junit" "tap" "github-actions" "hanging" }
    flag "--output-file <path>"
    flag "--show-output" help="Show captured output of passing tests"
    flag "--no-capture" help="Stream output instead of capturing it"
    flag "-u --update-snapshots" help="Update changed snapshots"
    flag "--ci" help="No .only, no new snapshots, no watch"
    flag "--keep-tmp" help="Keep tmp directories of passing tests"
    flag "--doc" help="Also run nieve code blocks in documentation"
    flag "--pass-with-no-tests"
    flag "--allow-read <path>" var=#true
    flag "--allow-write <path>" var=#true
    flag "--allow-run <program>" var=#true
    flag "--deny-net"
}
```

- **Grant flags are the ones from `nieve run`**, bounded by `test.grants`; a test run never prompts.
- **Entry-point tests use the same projection.** `cli.run([..])` feeds arguments to the package's `main` through the
  usage parser, so the test exercises help, errors (exit 2) and subcommand enums exactly as users
  hit them ([Subcommands](/notes/nieve-run#subcommands)); `cli.complete` exercises dynamic completers.
- **Editors.** `nieve lsp` serves code lenses ("Run test", "Debug") over every `#[test]` and
  fixture, hover shows the resolved fixture chain with scopes, go to definition jumps from a parameter
  to its fixture. A Neovim adapter (neotest) needs nothing but `--list --format json`, `file:line` and
  the `json` reporter.

## Implementation PR plan

Each PR keeps `nieve check` green and ships with examples under `examples/test/`. PRs 5 to 7 need the
[requirements stack](/notes/requirements#pr-stack) through `req/05-scopes`; 1 to 4 do not.

| PR | Branch | Scope |
| --- | --- | --- |
| 1 | `test/01-attributes` | The bundled `nv::test` package: `#[test]`, `#[each]`, `#[fixture]` attribute declarations, targets, argument checks; discovery by attribute; `nieve test --list` (text and JSON); ids; `only:` lint. |
| 2 | `test/02-runner` | Run tests on the `nieve run` interpreter ([#153](https://github.com/dxkbroom/nieve/pull/153)): one Execution per file, a `tasks`-like root scope per test, `assert`, `assert_eq`, `assert_ne`, `check*`, `expect_throws`, `fail`, operand rendering, exit codes, `-t`, `file:line`, `--exact`. Needs `Eq`/`Debug` from `str/03`. |
| 3 | `test/03-reporters` | `default`, `verbose`, `tree`, `dot`, `minimal` reporters, the live region, diffs with code frames, durations, summary; captured output; `json`, `junit`, `tap`, `github-actions`. |
| 4 | `test/04-scheduling` | `--jobs` thread pool, declared and random order with seeds, `--bail`, `--retry`, `--timeout` as cancellation with fuel budgets, flaky status, `--shard`, `--changed`, `--watch`, `hanging` reporter. |
| 5 | `test/05-fixtures` | Fixture resolution by parameter name, scopes, dependency and scope checks, `auto`, overriding, `#[each]` and fixture `params`, `ctx`, teardown through `resource_scope`, `FixtureScope.provide` (the unscoped provide). |
| 6 | `test/06-standard-fixtures` | `capture`, `tmp`, `env`, `cwd`, `stdin`, `clock`, `rng`, `logs` as runner-implemented providers of the host requirements; virtual time in the scheduler. |
| 7 | `test/07-sandbox` | `test.grants` ceilings and denial reports, `sandbox` (confined and rooted), `data`, `mem_fs`, `procs`, attenuation methods on host requirements. |
| 8 | `test/08-snapshots` | File and inline snapshots, redactions, `-u`, obsolete detection, `--ci`. |
| 9 | `test/09-config-tooling` | The `test` section and schema, `nieve.usage.kdl` entry and the completer, code lenses and fixture hovers in the LSP, the `cli` fixture, `--doc` doctests. |
| 10 | `test/10-host-fixtures` | The `nieve_test` library, host-exported fixtures, and tests for the Rune editor example (a headless `editor` fixture; its `keymap_lhs` lint rule gets `lint::test::run` cases collected by the same command). |

## Decisions from review

- **`Duration` in attributes.** Use `Duration` values for `timeout:` and other durations. A shorter
  duration literal is still welcome, but the type is `Duration`.
- **Test-only access to private items.** Kept as proposed in "File placement": a `#[test]` inside a
  source module, and a `foo_test.nv` beside `foo.nv` marked `#![test::for(foo)]`, can use that
  module's private items. Plain `*_test.nv` files and `tests/` see only `pub` items.
- **A matcher library** (`expect(x).to_equal(..)`) is deferred.
- **Coverage** is worth exploring: a `--coverage` flag with `text` and `lcov` output, from
  FuseVM's line table. Not in the first stack.
- **Property-based testing** is wanted, as a fixture over `rng` with shrinking, in the style of
  `proptest` and Hypothesis.
- **Fake data library** is wanted: generated realistic data in the style of Faker, Mimesis and
  Polyfactory, built on the same seeded `rng` so failures reproduce, and usable from property tests.
