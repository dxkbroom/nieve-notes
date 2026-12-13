status: merged
lane: test
next: stop

# 011 Test lane: the runner (`test/02`), without `Eq` and `Debug`

## Goal
`nieve test` runs tests. `test/01` (discovery and `--list`) is on `main` as `4d6db18`. The strings stack
(`Eq`, `Debug`, interpolation) is not on `main`, so this task builds the runner and the assertions
that need neither; `assert_eq`, `assert_ne` and operand rendering follow as `test/02b` after the strings
stack lands.

## Context
- Base: `origin/main` (`4d6db18` or newer). Worktree `../nieve-test/`, new branch `test/02-runner`.
- Design: [nieve test](http://localhost:4317/notes/nieve-test) (running, assertions, exit codes, filters)
  and the PR plan row 2. The tree interpreter and run machinery on `main` (`nieve_session::run`,
  `src/cli/run.rs`) are the engine; the run lane (task 004, `runtime/03..07`) is changing `src/cli/run*`
  right now, so reuse the session-level API and keep edits to `run.rs` minimal; if you need a hook in
  it, say so in the report.
- Answer to your question 007: keep `companion` for now (`#![test::companion(module)]`). Revisit the
  `for` spelling after the strings stack is on `main` and grammar changes are open again.

## Scope
- Run tests found by discovery, one execution per file; a failing test does not stop the rest.
- Assertions that need no `Eq`/`Debug`: `assert(cond, message?)`, `fail(message)`, `expect_throws` (typed
  error), soft `check(cond)`. Failure output shows file, line and the source text of the condition.
- Filters: `-t <substring>`, `--exact`, `file:line`; the default text reporter (name, status, duration,
  summary); exit codes (0 pass, 1 failures, 2 usage, 70 defect).
- A defect or a budget stop in one test is reported as that test failing, not a crash of the run.
- Examples under `examples/test/`, CLI tests, docs.

## Out of scope
- `assert_eq`, `assert_ne`, `check_eq` and operand rendering (`test/02b`). Reporters beyond the default
  (`test/03`), parallelism (`test/04`), fixtures (`test/05` on), requirements.

## Checks
- The merge gate; `rumdl check`; `mise run render` if the command's usage changed.

## Done when
- One draft PR `test/02-runner` on `main` (`gh stack`), gate green, `reports/011-test-runner.md`. If
  GitHub refuses PR creation again, push the branch and say so; the planner opens the draft.

## Review notes

Dec 10 (planner): `main` is now `716afc6` with the strings stack, so `Eq` and `Debug` exist. Keep this task as written; `assert_eq` and operand rendering are task 016, which follows in the same lane.

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
