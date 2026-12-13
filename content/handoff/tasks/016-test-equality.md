status: merged
lane: test
next: stop

# 016 Test lane: `assert_eq`, `assert_ne` and operand rendering (`test/02b`)

Take this after 011 (same lane; lowest ready number first). The strings stack is on `main` (`716afc6`),
so `Eq` and `Debug` exist.

## Goal
Equality assertions with readable failure output, as in the [nieve test](http://localhost:4317/notes/nieve-test)
design: `assert_eq(a, b)`, `assert_ne`, soft `check_eq` and `check_ne`, operand rendering with `debug`,
and a line diff for long strings and collections.

## Scope
- Compiler intrinsics or library functions as the design says (`assert*` as intrinsics with operand
  rendering); failure output shows both operands' source text and values (`Debug`).
- Diff rendering for multi-line strings and for `Vec` and `Map` values in the default reporter.
- Examples under `examples/test/`, CLI tests, docs.

## Out of scope
- Other reporters (`test/03`), fixtures, snapshots, matcher library (deferred).

## Checks
- The merge gate; `rumdl check`; `mise run render` if usage or man output changes.

## Done when
- One draft PR `test/02b-equality` on top of `test/02-runner`, gate green, `reports/016-test-equality.md`.

## Review notes

Dec 13, 3:35 AM (planner): merged #193 as `9e95b29`. Follow-up for a later test task: when `assert`
or `check` fails on a call, `condition_operands` evaluates the call's arguments a second time to
print them. That repeats side effects, and an error during the second evaluation replaces the
assertion failure. Capture the operand values during the first evaluation instead.
