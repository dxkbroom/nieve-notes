status: merged
lane: run
next: continue

# 003 Get #153 and #158 ready to merge

## Goal
The minimal `nieve run` (#153) and the embedding call API (#158) pass the merge gate, so the planner
can merge them into `main` before the rest of the run lane stacks on top.

## Context
- #153 `runtime/01-run-mvp` (base `main`, worktree `../nieve-run-mvp/`).
- #158 `runtime/02-embed-editor` (base `runtime/01-run-mvp`, worktree `../nieve-embed-src/`).
- Design: [nieve run](http://localhost:4317/notes/nieve-run), [Embedding API](http://localhost:4317/notes/embedding-api).
- Ship plan: http://localhost:4317/notes/ship-plan.

## Scope
- Make the two branches one `gh stack` (`gh stack init runtime/01-run-mvp runtime/02-embed-editor` or
  the equivalent), based on `origin/main` (`142b3eb` or newer).
- Run the merge gate on both heads. Fix whatever fails, in the branch where it belongs. Keep fixes small.
- If `main` moved, rebase the stack onto it and push with `--force-with-lease` (these two branches are
  now the run lane's).
- Tidy the PR descriptions only if they are wrong; no personal names.

## Out of scope
- New features. Anything from the strings stack. The strings worktrees.

## Checks
- `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo fmt --check`
  on each head.

## Done when
- Both PRs are drafts in one stack, the gate passes on both heads, and
  `reports/003-land-run-mvp.md` lists the results. The planner then marks them ready and merges.

## Review notes

Gate rerun by the planner on both heads (fmt, clippy -D warnings, test): pass. Stack #159 merged into `main` as `1f3d201` (#153 `4eca134`, #158 `fb41112`).
