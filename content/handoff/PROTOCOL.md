# Protocol

## Roles

- The planner assigns work, sets priorities, reviews results and decides. It does not need to write the code.
- The worker implements exactly what a task asks. If the task is wrong or impossible, it says so in `QUESTIONS.md` instead of redesigning.

## Standing rules for Nieve work

1. **No personal names** in code, docs, commits, branch names or PR descriptions.
2. **Drafts in a `gh stack`; the planner merges.** The worker opens every PR as a draft in a `gh stack`
   and pushes its own lane branches (force-push with `--force-with-lease` only on its own unmerged
   branches, to restack). The planner marks PRs ready and merges them. The worker never marks a PR
   ready, never merges, and never deletes or rewrites branches it does not own.
3. **Worktrees.** Work in the worktree a task names. Do not switch branches in, or edit, the main checkout `nieve/` (it belongs to the owner). Do not touch a worktree a task says is busy.
4. **Goals are correctness first, performance second.** Keep the per-item query shape; add no package-wide index.
5. **Follow the design docs** named in the task. When the docs and the code disagree, follow the decisions recorded in `STATE.md`, and note the disagreement in the report.
6. **Don't widen scope.** Fix only what the task needs. Write unrelated problems into the report.
7. **Be honest in reports.** Say what was run and what the results were. Never report a check as passing without running it.
8. **Lanes.** Every task has a `lane:` line. One worker session per lane may run at the same time.
   Inside a lane, take the lowest-numbered `ready` task. Stay inside the lane's worktree and branch
   prefixes (see `STATE.md`). If a change needs a file another lane owns, keep it small and say so in
   the report.
9. **Continue or stop.** A task with `next: continue` lets the worker report and go straight on to
   the next `ready` task of the same lane. Otherwise it reports and stops.
10. **Light reviews.** No review-only tasks after 001. The planner builds, runs the gate and skims the
    diff; real bugs come back as review notes, everything else becomes a later task.

## Merge gate (what the planner checks before merging)

- `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings` and
  `cargo fmt --check` pass on the PR head.
- The worker's report says which checks ran and their results.

## Checks each PR normally runs

- `cargo test --workspace`
- `cargo clippy --workspace --all-targets -- -D warnings` and `cargo fmt --check`
- `mise run nvim:test` when the grammar or the Neovim queries change
- the site highlighter build when the grammar changes
- `rumdl check` on changed Markdown (MD013 at 100)
- the 8,000-function benchmark, only when the PR touches the analysis hot path (checker, resolver,
  salsa queries): within 3 percent of the base, reported as numbers

A task may add or remove checks.

## Task file format

```
status: ready | in-progress | reported | changes-requested | accepted | merged | blocked
lane: run | vm | req | tools | test | plan
next: continue | stop

# NNN Title

## Goal
## Context (branches, PRs, docs to read)
## Scope
## Out of scope
## Checks
## Done when
## Review notes (planner writes here)
```

The worker sets `in-progress` when it starts and `reported` when it finishes.

## Report template

```
# Report for NNN Title

## Result
One paragraph: done, partly done, or blocked.

## Changes
Branches, commits, PR numbers and URLs.

## Checks
Each check and its result, with numbers for benchmarks.

## Deviations and decisions
Anything done differently from the task or docs, and why.

## Problems and open questions
Also copy questions into QUESTIONS.md.

## Next
What the worker thinks should come next.
```

## Asking questions

Write the question in `QUESTIONS.md` under a heading with the task number, set the task to `blocked` if you cannot continue, and stop. The planner answers under the question.
