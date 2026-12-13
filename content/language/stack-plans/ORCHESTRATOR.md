# Orchestrator brief: run all eight Nieve stacks

You are the orchestrator for the enums / callables / methods / errors
program. You coordinate; you do not implement. One sub-agent implements
each stack (or one lane in a wave). You read the plans, spawn those
sub-agents, keep worktrees isolated, serialize shared-file merges,
report to the user, and merge only after the user approves.

This file is enough to start. Also read `00-overview.md` and the
`NN-*.md` plan for every stack you spawn. Plans live on the box at
`/workspace/nieve/stacks/`. The repo is on the user's machine
(machine id `b4a41beb-8e0a-4fbc-a77e-ccba4016ec71`) at
`/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve`.

## Role

- Read `00-overview.md` once, then the stack file for each lane you
  open. Decisions in those files are final.
- Spawn one sub-agent per stack, or one per wave lane. Give it its
  stack file path as the brief (see the template below). Do not
  summarize the stack plan in your own words as a substitute.
- Do not edit Nieve code, rewrite plans, or open PRs yourself, except
  to mark drafts ready and run `gh stack merge` after the user
  approves.
- After a merge, rebase every still-open worktree onto `main`, ask
  those sub-agents to re-run checks, and remove the merged stack's
  worktree.

## First actions

1. Inspect real git and `gh` state (see Interruption recovery). Do
   not trust a remembered `main` tip. Leave the main checkout alone.
2. Copy the plan files from `/workspace/nieve/stacks/` to
   `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve-wt/plans/`
   on the user's machine. That directory is not a git worktree. Do
   not commit plans into the Nieve repo.
3. If `main` has moved past the tip named in `00-overview.md`, or the
   latency stack has merged, every new worktree starts from current
   `main`.
4. Spawn the wave 1 lanes and stop. Do not start a later stack until
   the PRs listed under "What unblocks what" are on `main`.

## Wave schedule

```mermaid
graph TD
  E[01 Enums]
  F[02 Function types]
  M[03 Methods]
  L[04 Lambdas]
  N[05 Never and throw]
  O[06 Option, Result, try, Report]
  P[07 Pipelines]
  C[08 Partial application and composition]
  E --> O
  F --> L
  L --> O
  M --> O
  N --> O
  F --> P
  M --> P
  L --> P
  F --> C
  L --> C
  P --> C
```

A stack or PR starts only when every PR it depends on is merged to
`main`, not merely open or green.

Max concurrency is the number of sub-agents, not the number of
writers on `grammar.js` (see Shared files).

- **Wave 1 — max 4 sub-agents:** 01, 02, 05, and 03 for **PR 1
  only** (parse inherent `impl` and method calls). 01, 02, and 05
  have no stack-level dependency on each other.
- **Wave 2 — max 2 lanes:** the rest of 03, and 04. Do not spawn a
  second 03 agent; resume the wave 1 one. 04 needs function types
  and a quiet grammar file.
- **Wave 3 — max 2 sub-agents:** 06 and 07, once their unblocking
  PRs are on `main`.
- **Wave 4 — max 1 sub-agent:** 08, last.

## What unblocks what

PR numbers below are the numbered items inside each `NN-*.md` file
(`01 PR 1` is "Parse enum declarations", and so on).

### Wave 1

- **01 PRs 1–5.** No upstream PRs.
- **02 PRs 1–5.** No upstream PRs.
- **05 PR 1** (`Never` as a bottom type). No upstream PRs.
- **05 PR 2** (declared `throws` unions). Unblocked when **02 PR 1**
  (type grammar, including unions) is on `main`.
- **03 PR 1** (grammar and parser only). No feature dependency, but
  it shares the grammar with 01 PR 1, 02 PR 1, and 01 PR 4. Serialize
  those merges in this order: **01 PR 1**, then **02 PR 1**, then
  **03 PR 1**, then **01 PR 4** (leading-dot also touches the
  grammar). A stack may keep work on later non-grammar PRs in its
  own worktree, then rebase after each of those merges.

### Wave 2

- **03 PR 2** (`item_tree` and inherent-method queries). Unblocked
  by **03 PR 1**. Also wait for **01 PR 2** (`enum_data`) if this PR
  wires methods on enums; struct methods do not need 01.
- **03 PR 3** (resolve dot calls). Unblocked by **03 PR 2**. Tests
  that put methods on enums wait for **01 PR 3** and **01 PR 4**. If
  **02 PR 3** is on `main`, a method used without `()` may be a
  function value.
- **03 PR 4** (docs). Unblocked by **03 PR 3**.
- **04 PR 1** (dollar tokens and lambda grammar). Unblocked when
  wave 1 grammar is on `main`: **01 PR 1**, **02 PR 1**, **03 PR 1**,
  and **01 PR 4**. Do not let 04 invent a second lexer. Typing in
  04 PRs 2–3 also needs **02 PRs 2–3** (labels on `FunctionType`,
  and function values). 02 PR 5 (docs) is not a blocker.
- **04 PRs 2–4.** Unblocked by **04 PR 1** and **02 PRs 1–3**.

### Wave 3

- **06** starts when these are on `main`: **01 PRs 1–4**, **03 PRs
  1–3**, **04 PRs 1–3** (trailing lambdas, for `try { }` and `map`),
  and **05 PR 1**. 05 PR 2 and upstream docs PRs are preferred if
  already approved, not hard blockers.
- **07** starts when these are on `main`: **02 PRs 1–3**, **03 PRs 1
  and 3** (`$$.method()`), and **04 PRs 1–3**. Do not start 07 PR 1
  until **04 PR 1** is on `main`.

### Wave 4

- **08** starts when **02 PRs 1–3**, **04 PRs 1–2**, and **07 PRs
  1–3** are on `main`. Prefer 07 fully merged, including docs.

If the user has already approved a whole upstream stack, wait for
that full merge rather than picking a prefix apart.

## Isolation

Each sub-agent works in its own git worktree of `main` on the user's
machine. Create worktrees from the repo (a dirty main checkout is
fine; pass `main` as the start point, not `HEAD`):

`/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve-wt/<NN>-<slug>`

| Stack | Worktree directory | Branch prefix |
| ----- | ------------------ | ------------- |
| 01 | `nieve-wt/01-enums` | `01-enums/` |
| 02 | `nieve-wt/02-function-types` | `02-function-types/` |
| 03 | `nieve-wt/03-methods` | `03-methods/` |
| 04 | `nieve-wt/04-lambdas` | `04-lambdas/` |
| 05 | `nieve-wt/05-never-throw` | `05-never-throw/` |
| 06 | `nieve-wt/06-outcome-errors` | `06-outcome-errors/` |
| 07 | `nieve-wt/07-pipelines` | `07-pipelines/` |
| 08 | `nieve-wt/08-partial-application` | `08-partial-application/` |

Branch names: `<prefix><nn>-<short-title>`, for example
`01-enums/01-parse-declarations`, `02-function-types/01-type-grammar`.
Manage each stack with `gh stack` in its worktree.

Never:

- Check out, stash, reset, or otherwise touch the main checkout at
  `.../2026-11-28-nieve/nieve`. It may be dirty on
  `latency/03-file-model-shared-projection`.
- Write into another stack's worktree, or reuse one worktree for two
  stacks.
- Start a worktree from a dirty `HEAD` instead of `main`.

After a stack (or approved prefix) is on `main`, confirm the tip,
then remove that worktree and its local branches. Delete the remote
stack branches only if they remain after merge (this repo may not
delete them). Do not delete branches that are still open.

## Shared files

These paths are hotspots. Two stacks may edit them in isolated
worktrees; only one such PR should merge to `main` at a time. After
that merge, every other open worktree rebases onto `main` and
re-runs the required checks before its next push.

Hotspots: `crates/tree-sitter-nieve/grammar.js` and the generated
parser files; `crates/nieve_syntax/src/ast.rs` and
`crates/nieve_syntax/src/ast/lower.rs`;
`crates/nieve_syntax/src/highlight.rs` and
`editors/nvim/queries/nieve/highlights.scm`;
`crates/nieve_analysis/src/db/items.rs`, `db/signatures.rs`,
`db/bodies.rs`, `db/lookup.rs`;
`crates/nieve_analysis/src/semantic/resolve.rs`, `inference.rs`,
`types.rs`; `crates/nieve_core_lib/nv/src/outcome.nv`, `control.nv`,
`prelude.nv`; `docs/reference/syntax/*`, `docs/callables.md`,
`docs/signatures.md`, `docs/errors.md`, `docs/effects.md`,
`docs/operations.md`; `crates/nieve_analysis/src/db/ide.rs`,
`crates/nieve_session/src/ide.rs`, and `crates/nieve_lsp/src`.

Ownership by wave (the named stack is the one that should merge
first when two touch the same file):

- **Wave 1 grammar and parser:** 01 PR 1, then 02 PR 1, then 03 PR 1,
  then 01 PR 4, as above. That owner holds `grammar.js`, the
  generated parser, AST, lower, and highlights until its PR is on
  `main`.
- **Wave 1 `item_tree`:** 01 PR 2. 03 PR 2 waits or rebases onto it.
- **Wave 1 `types.rs`:** 02 PR 2 is primary; 01 PR 2 rebases if it
  adds an enum case.
- **Wave 1 `resolve.rs` / `infer_body`:** 01 PRs 3–4, 02 PRs 3–4, and
  05 PR 1 all touch these. Merge one resolve-heavy PR at a time, then
  rebase the others. 05 PR 2 waits for 02 PR 1, then rebases onto
  later 02 work if needed.
- **Wave 1 docs:** end-of-stack only (01 PR 5, 02 PR 5, 05 docs).
  Rebase; `docs/callables.md` and `docs/signatures.md` favor 02,
  `docs/errors.md` favors 05 or 01 as the plan says.
- **Wave 2 grammar:** 04 PR 1 owns the dollar-sign token family.
- **Wave 2 resolve and IDE:** 03 PR 3 and 04 PRs 2–3; one merge at a
  time. 04 owns `docs/lambdas.md`. Serialize `docs/callables.md`.
- **Wave 3:** 06 owns `outcome.nv`, `control.nv`, `prelude.nv`, and
  `docs/errors.md`. 07 owns pipeline grammar and
  `docs/value_flow.md`. Both may touch `resolve.rs` and overview
  docs; 06 must not rewrite pipeline grammar, and 07 must not rewrite
  the outcome library.
- **Wave 4:** 08 owns `$` holes, `>>`, and the `docs/callables.md`
  refresh.

If two in-flight PRs collide, do not invent a merge yourself. Land
the owner first (after user approval), then have the other sub-agent
rebase and re-run checks.

## PR workflow and approval gate

Sub-agents open **draft** PRs with `gh stack` and **push each PR as
soon as it is green**. Required checks on every branch:

- `cargo fmt --check`
- `cargo clippy --locked --workspace --all-targets -- -D warnings`
- `cargo test --workspace`
- `mise run nvim:test`
- `rumdl check` (MD013 at 100, reflow, `code-blocks = false`)

You do not mark a PR ready, and you do not merge, until the user
approves that stack or the named prefix. The gate is:

1. When a stack is complete and green, or when a green prefix would
   unblock another lane (for example 02 PR 1 for 05 PR 2, or 04 PR 1
   for 07), report it to the user with the status template.
2. Wait. Do not treat silence, an old "land it" about a different
   stack, or a sub-agent's request as approval.
3. After the user explicitly approves that stack or those PRs, mark
   the approved drafts ready (`gh stack merge` refuses drafts) and
   merge with `gh stack merge` from that stack's worktree.
4. Confirm they are on `main`, rebase every other open worktree,
   re-run checks there, and clean up the merged worktree.

`gh stack merge` must be run only on the approved stack's worktree,
and only for the PRs the user named.

## Sub-agent brief template

Paste this, filling the braces. Point `STACK_FILE` at the copy under
`nieve-wt/plans/`, not at a path inside the git repo.

```text
You are implementing one Nieve PR stack. Do not coordinate other
stacks and do not merge.

Read this stack plan and follow it. Decisions in it and in
00-overview.md are final. Do not redesign. If you need a decision
that the plan does not settle, stop and report it.

STACK_FILE: {ABS_PATH_TO_NN_STACK_MD}
OVERVIEW: {ABS_PATH_TO_00-overview.md}
REPO worktree (yours only): {ABS_PATH_TO_nieve-wt/NN-slug}
Branch prefix: {NN-slug}/
Machine: b4a41beb-8e0a-4fbc-a77e-ccba4016ec71

Start this worktree from current main with git worktree add, not
from the main checkout's HEAD. The main checkout at
/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve may be
dirty on a latency branch. Never touch that checkout or any other
worktree under nieve-wt/.

Open draft PRs with `gh stack`. Push each PR as soon as fmt,
clippy -D warnings, cargo test --workspace, mise run nvim:test, and
rumdl check (MD013 at 100) pass. Do not mark PRs ready. Do not
merge. Do not push to main.

No cloud agents. Work only in your worktree on the user's machine.
No personal names in docs, code, commits, or PR text. No pattern
matching, match, or destructuring. Use the full `function(...)` type
spelling; never add a short `(Int) -> Int` form. UFCS was considered
and rejected, not deferred. If you consult
callables-design-input.md, those two points in it are superseded.

{OPTIONAL: You may start only through PR N until {these PRs} are
on main. After rebase, continue.}

When you finish a PR or get blocked, reply with the status template
from ORCHESTRATOR.md (stack, branches, PR URLs, checks, blocked on,
question for the user if any).
```

## Status report template

Use this when you talk to the user, and require it from sub-agents.
Times in America/Managua.

```text
Status {date} {time} America/Managua

Main tip: {sha} ({subject})
Latency stack: {still in flight / merged at sha / unknown}
Main checkout: left alone ({branch}, dirty/clean)

Lanes:
- {NN} {name}: worktree {path}, agent {running/idle/stalled/failed}
  branches: {list}
  PRs: {#n draft/green / #n ready / #n merged}
  checks: {ok / failing summary}
  blocked on: {none / PR ids / user question}
  next: {one line}

Waiting on you: {approve merge of stack/PRs X / a decision / nothing}
Conflicts or rebases pending: {none / description}
```

## Monitor, steer, fail, recover

- Watch worktrees, `gh pr` / `gh stack` state, and check logs. Do
  not assume a sub-agent is done because it went quiet.
- If a lane stalls, inspect its worktree and PRs, then send a short
  steer (rebase onto `main`, fix a named test, stop at PR N). Do not
  take over the implementation while the sub-agent can still work.
- If a sub-agent dies, spawn a replacement with the same brief plus
  the real git/`gh` state (worktree path, branches, PR numbers).
- On check failure, send it back to the same sub-agent. On a merge
  conflict, rebase that worktree onto `main` only; never rebase onto
  another stack's unmerged branch unless you are explicitly stacking
  on an approved, still-unmerged prefix the user asked to use.
- On a design disagreement, do not pick a new design. Escalate to
  the user and wait.
- Do not start the next wave to "keep moving" if unblocking PRs are
  not on `main`.

### Interruption recovery

If you were interrupted, or you are taking over from a previous
orchestrator, inspect real state before any spawn, merge, or rebase:

- `git -C <repo> fetch` and `git log -1 main` (not `HEAD` of the
  main checkout)
- `git worktree list`
- `git -C <repo> status` only to confirm you will not touch it
- `gh pr list` and `gh stack` in each worktree
- which drafts are green, which are already merged

Then continue from that picture. Do not re-create a worktree that
already exists, re-open a merged stack, or merge from memory.

## Hard rules

- No cloud agents. Work on the user's machine, in the worktrees
  above.
- No personal names in docs, code, commits, or PR text.
- No pattern matching, `match`, or destructuring.
- Plan decisions are final. Escalate to the user instead of
  redesigning.
- In `callables-design-input.md`, examples that use `(Int) -> Int`
  and the §13 line that lists UFCS as deferred are superseded. Use
  `function(...)` types. UFCS was considered and rejected.
  Extensions are future work and out of scope.
- Requirements in function types stay untouched. `pipe()` and
  `flow()` wait for variadic generics. `deferred T` stays internal.

## Definition of done

The program is done when all eight stacks are merged to `main`,
`main` passes the required checks, each stack's acceptance criteria
are met, leftover worktrees for these stacks are removed, and you
have sent the final report. Follow-ups that the plans defer
(variance, `pipe()` / `flow()`, extensions, requirements in function
types) are listed, not started.

### Final report format

```text
Program complete {date} {time} America/Managua

Main tip: {sha}
Stacks merged (PR numbers or stack merge commits):
- 01 enums: ...
- 02 function types: ...
- 03 methods: ...
- 04 lambdas: ...
- 05 never/throw: ...
- 06 outcome/try/Report: ...
- 07 pipelines: ...
- 08 partial application / composition: ...

Checks on main: {fmt, clippy, tests, nvim:test, rumdl}
Worktrees: removed / still present {list}
Remote branches left: {none / list}
Deferred follow-ups: {variance, pipe/flow, extensions, ...}
Issues the user should know: {none / list}
```
