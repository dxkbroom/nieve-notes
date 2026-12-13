status: accepted
lane: plan
next: stop

# 001 Review the open strings PRs

## Goal
An independent review of draft PRs #152, #154, #156 and #157 (the strings stack so far), so problems are found before the stack lands.

## Context
- Design: `../language/strings/00-overview.md` to `../language/strings/09-end-to-end.md`, plus the decisions in `STATE.md`.
- PRs: `gh pr view 152`, and the same for 154, 156, 157. Check out the branches read-only if needed, for example with `git -C ../nieve fetch origin` and `git show`.

## Scope
- Compare each PR with its item in the strings PR stack plan and the settled decisions.
- Look for correctness bugs, missing diagnostics, missing tests, and doc drift.
- Run `cargo test --workspace` on #157's head in a scratch worktree you create (for example `../nieve-review-001`), not in `nieve-strings-impl/`.

## Out of scope
- Do not change any strings branch, push, or comment on GitHub.
- Do not touch `nieve-strings-impl/` or the main checkout.

## Checks
- `cargo test --workspace` on #157.

## Done when
- `reports/001-review-strings-prs.md` lists findings per PR, each with file and line, severity, and a suggested fix.

Accepted Dec 10. Real bugs are listed in `STRINGS-NOTES.md` for the strings worker.
