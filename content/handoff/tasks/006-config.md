status: merged
lane: tools
next: stop

# 006 Tools lane: nieve.jsonc and its schema

## Goal
Project configuration in `nieve.jsonc` that every later tool reads (lint, fmt, test, run ceilings,
check levels), with a generated JSON Schema.

## Context
- Base: `origin/main`. New worktree `../nieve-tools/`. Branch `lint/01-config` (the first PR of the
  lint stack).
- Design: [nieve.json](http://localhost:4317/notes/nieve-json) (file name and format, lookup and
  merging, sections, the schema and `render:schema`, the repo's own file) and
  [Lint and analyzers, implementation stack](http://localhost:4317/notes/lint-analyzers).
- Decision D20: `nieve.jsonc` primary, `nieve.json` accepted and parsed the same, `.jsonc` wins.
- Q9 decision: plugin lint rules from dependencies are opt-in through `lint.plugins`; the schema
  should have that key. Q8: `public_requires_explicit` is a rule name, off by default.

## Scope
- A `nieve_config` crate: JSONC parsing (comments, trailing commas) with spans for errors, lookup
  from a file up to the workspace root, merging and `overrides`, typed sections. Sections that no
  tool reads yet are parsed and validated but unused.
- `nieve schema config` prints the schema; a `render:schema` mise task writes `schema/`; the repo gets
  its own `nieve.jsonc` with `$schema`.
- Config errors are reported with the file and span, like other diagnostics.

## Out of scope
- `nieve lint` itself (`lint/02`), formatter options beyond the schema, LSP use of the config.

## Checks
- The merge gate, `rumdl check` on changed Markdown.

## Done when
- One draft PR `lint/01-config` on `main` (start a `gh stack` for the lint lane), gate green, and
  `reports/006-config.md` with results.

## Review notes

Dec 10 (planner): the report looks good, but `lint/01-config` is based on `142b3eb` and `main` is now `1f3d201`
(run MVP merged). A trial merge conflicts in `src/cli.rs` only: both sides add a `mod`, a `use` and a
`Commands` variant (`schema` here, `run` there). Keep both. Please rebase `lint/01-config` onto
`origin/main`, regenerate `nieve.usage.kdl`, the man page and `schema/` if they changed, rerun the gate,
force-push with lease and update the report. The planner then marks #161 ready and merges. No other
changes requested. After that, `next: stop`: the lint lane waits for strings on `main` (`lint/02`).

Dec 10 (planner): gate rerun (fmt, clippy, test 436 passed, render:schema leaves the tree clean). #161 merged into `main` as `a751f54`.
