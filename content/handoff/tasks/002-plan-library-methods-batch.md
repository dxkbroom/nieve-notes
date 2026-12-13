status: accepted
lane: plan
next: stop

# 002 Plan the core library methods batch

## Goal
A PR stack plan for the core library methods batch, ready to implement once the strings stack is on main.

## Context
- Scope and decisions are in `STATE.md`, section "Planned after strings lands on main".
- Probes and blocked cases: `../../archive/library-methods-scratch/` (README, `core-lib.patch`).
- Inspiration: Kotlin, Laravel/PHP collections and strings, Python.
- Current library: `../nieve-strings-impl` is busy; read the library from `origin/main` or from #157 instead.

## Scope
- Inventory every method the bundled library should get, per type: `String`, `Option`, `Result`, and the nine collection types.
- List the language features the batch needs (trait default bodies, effect forwarding, operations through trait bounds, lambda inference fix, field visibility) and where each lands in the stack.
- Propose the PR order, with checks and acceptance for each PR.
- Write it to `../language/library-methods/00-overview.md` (new folder), with topic files if useful.

## Out of scope
- No code changes in any Nieve worktree. Planning only.

## Checks
- Spot-check proposed signatures with `nieve check` in a scratch copy if helpful.

## Done when
- The plan exists and `reports/002-plan-library-methods-batch.md` summarizes it and lists open questions.

Accepted Dec 10. Questions answered in `QUESTIONS.md`.
