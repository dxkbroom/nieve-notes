---
title: TL;DR, the latest
label: TL;DR
summary: The latest in brief: what landed, what Cursor is working on, what needs attention, the risks, and quick links.
status: living
order: 0
updated: 2026-12-13
layout: wide
---

As of Dec 13, 2026, 1:25 AM (Managua time). `main` is `a5a4711` and no PRs are open.

## At a glance

```ui stats
label: main
value: @main
hint: No PRs are open
tone: good
href: https://github.com/dxkbroom/nieve/commit/@main

label: Stacks merged
value: @merged of @total
hint: of the stacks that ship
tone: good
href: /notes/status

label: Merged overnight
value: @night-prs PRs
hint: in @night-stacks stacks, Dec 12 and 13

label: In progress
value: @working
hint: Cursor tasks, started at 1:12 AM
tone: info
href: #in-progress

label: Open PRs
value: @open-prs
hint: Nothing waiting for review

label: Needs attention
value: 2
hint: the flaky fusevm test and the large_file_report check
tone: warn
href: #needs-attention
```

- **All 22 of Cursor's draft PRs merged overnight** in seven stacks. `main` went from `716afc6` to `a5a4711`.
- **Cursor is working again.** At 1:12 AM it started 008, 009, 014, 015 and 016 from a fresh `origin/main`.
- **Two follow-ups are open:** the flaky fusevm test, and the `large_file_report` latency check that fails on `main`.
- **Nothing is waiting on a decision from the owner.** The open items are engineering follow-ups.
- **The notes moved into `notes/`** and the site was redesigned with tabs, search and landing pages.

## What landed in the last day

Merged by the planner on the night of Dec 12 and 13, bottom-up, each stack gated with fmt, clippy and the workspace tests. Click a dot or a card for the stack; every PR and commit links to GitHub.

```ui merge-timeline batch=night
```

### Earlier, on Dec 10

The strings stack (#152 to #176), the run MVP and embedding (#153, #158), config (#161) and test attributes (#174) had merged before that.

```ui merge-timeline batch=earlier
```

## In progress

Five tasks, all started by Cursor at 1:12 AM from a fresh `origin/main`, in five lanes. The planner reviews and merges each stack as Cursor reports it.

```ui task-cards state=working
```

## Next after that

```ui flow
Write the tasks@info | The planner writes the tasks for `req/05` and later; they are not written yet.
Rebase point R2@violet | `vm/06` and `req/05` are on `main`.
Async and the corpus@good | Async and the ported luastd corpus start once R2 is reached.
Later work@neutral | Streams, `sys::net` and grants, the rest of `nieve test` (property-based testing, fake data, coverage), lint rules in Nieve, and the rest of the formatter.
Deferred@neutral | The shell (`nieve sh`) stays deferred.
```

## Needs attention

```ui callout type=warning title="Flaky fusevm test"
`request_halt_after_pipeline_begin_before_subshell_end_host` fails in about 2 of 8 runs and then poisons a shared lock, so about 1,468 other tests fail with it. Cursor is fixing it in 009.
```

```ui callout type=warning title="Cold-check performance"
#179 was merged on Cursor's quiet measurement (+0.7 percent against the pre-strings baseline). The planner's runs were too noisy to confirm it. `large_file_report` fails on `main` (about 320 ms against about 286 ms expected), so it needs recalibrating and a quiet re-measure.
```

```ui callout type=note title="req/05 and later scope"
Not urgent; the planner writes those tasks from the [requirements](/notes/requirements#pr-stack) plan.
```

```ui callout type=tip title="Handoff questions"
Nothing in [QUESTIONS.md](/notes/handoff--questions) is still open; the grammar overlap between requirements and the library features was resolved by keeping both changes.
```

## Risks

```ui callout type=risk title="Stale lane branches"
Cursor's local lane branches were stale after the planner's rebases. It says it started from a fresh `origin/main`, but rebases of its new stacks may still hit the generated files.
```

```ui callout type=risk title="Five lanes touching shared files"
Five lanes running at once will touch shared files (`src/cli.rs`, the grammar, the corpus snapshot), so expect rebase conflicts when they merge.
```

## Quick links

```ui links
kicker: Dashboard
title: Current status
href: /notes/status
desc: Every stack and lane, with filters.

kicker: Plan
title: Ship plan
href: /notes/ship-plan
desc: What ships, in which stacks and order, and how the work is split.

kicker: Handoff
title: Handoff state
href: /notes/handoff--state
desc: The current picture from the planner.

kicker: Handoff
title: Handoff log
href: /notes/handoff--log
desc: The running log of what the planner and the worker did.

kicker: Report
title: 012 requirements
href: /notes/handoff--reports--012-requirements-1

kicker: Report
title: 013 library features
href: /notes/handoff--reports--013-lib-features

kicker: Report
title: 017 cold-check performance
href: /notes/handoff--reports--017-perf-cold-check

kicker: Discussion
title: Discussion log
href: /notes/log

kicker: Discussion
title: Decisions
href: /notes/decisions

kicker: Discussion
title: Open questions
href: /notes/open-questions

kicker: GitHub
title: Pull requests
href: https://github.com/dxkbroom/nieve/pulls
```
