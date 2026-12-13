status: merged
lane: test
next: stop

# 007 Test lane: `#[test]` attributes, discovery and `nieve test --list`

## Goal
The first PR of the `nieve test` stack: the bundled `nv::test` package with the attribute
declarations, test discovery, and `nieve test --list`. No running yet.

## Context
- Base: `origin/main` (`1f3d201` or newer). New worktree `../nieve-test/`, branch `test/01-attributes`.
- Design: [nieve test](http://localhost:4317/notes/nieve-test) (attributes, file placement, discovery,
  ids, `only:`) and the "Implementation PR plan" row 1. Decisions D27 and D28.
- Ship plan: http://localhost:4317/notes/ship-plan. Strings is not on `main`; do not depend on
  `Eq`, `Debug` or interpolation. Grammar changes are not allowed in this PR.
- The attribute declaration style: see how the bundled `cli` and other bundled attribute packages are
  declared in `crates/nieve_core_lib/nv/`. The strings stack edits that directory too, so add new
  files rather than editing existing ones where you can.

## Scope
- `nv::test` bundled package: `#[test]`, `#[each]`, `#[fixture]` declarations, targets and argument
  checks (`timeout:` is a `Duration`).
- Discovery by attribute (inline `#[test]` and `*_test.nv` files, `#![test::for(foo)]`), stable ids.
- `nieve test --list` in text and JSON; the `only:` lint; examples under `examples/test/`; tests in
  `tests/cli.rs`; docs and the man page entry for the command.

## Out of scope
- Running tests (`test/02`, needs `Eq` and `Debug` from the strings stack), reporters, fixtures.

## Checks
- The merge gate, `rumdl check` on changed Markdown.

## Done when
- One draft PR `test/01-attributes` on `main` in a `gh stack` (a new stack for the test lane), gate
  green, and `reports/007-test-attributes.md` with results.

## Review notes

Dec 10 (planner): GitHub accepted the create on retry; opened draft #174 from `test/01-attributes`. Gate rerun (fmt, clippy, 438 tests, `mise run render` clean). Merged as `4d6db18`. `companion` stays for now.
