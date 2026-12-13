status: merged
lane: lib
next: stop

# 013 Library lane: language features for the methods batch (`lib/01` to `lib/07`)

## Goal
The language features the core library needs, in the order of the plan.

## Context
- Base: `origin/main` after strings lands. New worktree `../nieve-lib/`.
- Plan: `../language/library-methods/` (`00-overview.md`, `01-language-features.md`). Decisions on its six
  open questions are in `QUESTIONS.md` (task 002 section).
- Probes and blocked cases: `../../archive/library-methods-scratch/`.
- Q7: integer arithmetic traps by default, with `wrapping_*` and `checked_*` (returning `Option`).
- `lib/01` changes the grammar (trait default bodies). Do it first and push early: the requirements
  lane rebases over it.

## Scope (one PR per branch, stacked, plan order)
`lib/01-trait-defaults`, `lib/02-bound-ops`, `lib/03-effect-forward`, `lib/04-variant-as-fn`,
`lib/05-field-visibility` (`pub` or private-to-file only), `lib/06-overflow-and-widths`,
`lib/07-assign-toggle`, each with the acceptance in the plan, examples, diagnostics corpus entries, and
docs for the language feature.

## Out of scope
- The methods themselves (`lib/08` onward, task 014).

## Checks
- The merge gate (`cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test --workspace`); `mise run nvim:test` and the site highlighter build when the grammar or
  queries change; `rumdl check` on changed Markdown; `mise run render` if usage or man output changes;
  the 8,000-function benchmark when a PR touches the checker or resolver (within 3 percent).

## Done when
- Seven drafts in one `gh stack`, gate green on each, `reports/013-lib-features.md`.

## Review notes

Dec 10 (planner): the strings stack is on `main` (`716afc6`). Start from `origin/main`. Status flipped from blocked to ready.
Do `lib/01` first and push it early. Strings is on `main`, so `String` intrinsics, `Display` and `Debug` exist as the plan assumed (`Result<String, Utf8Error>` for `decode_utf8`).

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
