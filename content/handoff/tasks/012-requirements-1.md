status: merged
lane: req
next: stop

# 012 Requirements lane: `req/01` to `req/04`

## Goal
Requirements as designed, mandatory only: syntax, declarations, inference and `provide`.

## Context
- Base: `origin/main` after strings lands. Worktree `../nieve-req/`. Also rebase over `lib/01` if the lib
  lane has already merged its trait-default grammar change.
- Design: [Requirements](http://localhost:4317/notes/requirements) (including the PR stack table, `Names`,
  and "Later: optional consumption", which is NOT in scope), decisions D24 to D26.
- The names are the option B names: `task_scope`, `tasks`, `supervised`, `spawn`, `Task<T, E>`.

## Scope (one PR per branch, stacked)
1. `req/01-syntax`: grammar for `requirement` declarations and `requires` clauses, AST, Neovim and
   editor highlight queries, parse-only tests.
2. `req/02-declarations`: requirement items, the `requirements:` import selector, `RequirementRef<V>`
   parameters, go to definition and references, `nv::requirement::*` diagnostic declarations.
3. `req/03-inference`: `name()` lookups, requirement sets in effects, SCC inference, explicit clause
   coverage, hover and `nieve lsp declaration` show `requires`.
4. `req/04-provide`: `provide(requirement, value) { }` with `satisfy`, `unused_provide`,
   effect-polymorphic callbacks carry requirements, function type syntax.

## Out of scope
- `req/05` onward (scopes, roots, comptime, docs: a later task), optional requirements, `Context<R>`.

## Checks
- The merge gate (`cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test --workspace`); `mise run nvim:test` and the site highlighter build when the grammar or
  queries change; `rumdl check` on changed Markdown; `mise run render` if usage or man output changes;
  the 8,000-function benchmark when a PR touches the checker or resolver (within 3 percent).

## Done when
- Four drafts in one `gh stack` on `main`, gate green on each, `reports/012-requirements-1.md`.

## Review notes

Dec 10 (planner): the strings stack is on `main` (`716afc6`). Start from `origin/main`. Status flipped from blocked to ready.
Grammar is open again. If task 013 (`lib/01`, trait default bodies) has merged first, rebase over it; if not, push `req/01` early and tell the lib lane in `QUESTIONS.md`. The strings grammar (interpolation, raw strings) is in `main`: highlight queries and the site highlighter must keep working (`mise run nvim:test`, `mise run site:build`).

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
