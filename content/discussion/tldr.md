---
title: TL;DR, the latest
label: TL;DR
summary: The latest in brief: what landed, what Cursor is working on, what needs attention, the risks, and quick links.
status: living
order: 0
updated: 2026-12-13
---

As of Dec 13, 2026, 1:25 AM (Managua time). `main` is `a5a4711` and no PRs are open.

## At a glance

- **All 21 of Cursor's draft PRs merged overnight** in seven stacks. `main` went from `716afc6` to `a5a4711`.
- **Cursor is working again.** At 1:12 AM it started 008, 009, 014, 015 and 016 from a fresh `origin/main`.
- **Two follow-ups are open:** the flaky fusevm test, and the `large_file_report` latency check that fails on `main`.
- **Nothing is waiting on a decision from the owner.** The open items are engineering follow-ups.
- **The notes moved into `notes/`** and the site was redesigned with tabs, search and landing pages.

## What landed in the last day

Merged by the planner on the night of Dec 12 and 13, bottom-up, each stack gated with fmt, clippy and the workspace tests:

| Stack | PRs | Merge commit | Merged (Managua time) |
| --- | --- | --- | --- |
| VM foundation: FuseVM fork, HIR, IR | #162 to #164 | `70c4b82` | Dec 12, 11:10 PM |
| Run command line: usage-spec, shebang, arg types, subcommands, `-e` and tasks | #168 to #172 | `4221825` | Dec 12, 11:23 PM |
| `nieve lint` with bundled Rust rules | #178 | `a3df69e` | Dec 12, 11:38 PM |
| Test runner: `assert`, `check`, `fail`, `expect_throws` | #177 | `f0acb67` | Dec 12, 11:53 PM |
| Cold-check performance fix | #179 | `f21d03d` | Dec 13, 12:29 AM |
| Library language features | #180 to #186 | `63d1b53` | Dec 13, 12:45 AM |
| Requirements: syntax, declarations, inference, `provide` and `satisfy` | #188 to #191 | `a5a4711` | Dec 13, 1:03 AM |

Earlier on Dec 10 the strings stack (#152 to #176), the run MVP and embedding (#153, #158), config (#161) and test attributes (#174) had merged.

## In progress

- **008 host operations** (`host/01` to `04`), run lane.
- **009 VM chunks and running on the VM** (`vm/04`, `vm/05`), vm lane, with the flaky fusevm test fix first.
- **014 library methods** (`lib/08` to `12`), lib lane.
- **015 formatter** (`fmt/01` to `03`), tools lane.
- **016 test equality**, `assert_eq` and `assert_ne`, test lane.

## Next after that

- The planner writes the tasks for `req/05` and later; they are not written yet.
- Async and the ported luastd corpus start once `vm/06` and `req/05` are on `main` (rebase point R2).
- Later: streams, `sys::net` and grants, the rest of `nieve test` (property-based testing, fake data, coverage), lint rules in Nieve, and the rest of the formatter.
- The shell (`nieve sh`) stays deferred.

## Needs attention

- **Flaky fusevm test.** `request_halt_after_pipeline_begin_before_subshell_end_host` fails in about 2 of 8 runs and then poisons a shared lock, so about 1,468 other tests fail with it. Cursor is fixing it in 009.
- **Cold-check performance.** #179 was merged on Cursor's quiet measurement (+0.7 percent against the pre-strings baseline). The planner's runs were too noisy to confirm it. `large_file_report` fails on `main` (about 320 ms against about 286 ms expected), so it needs recalibrating and a quiet re-measure.
- **`req/05` and later scope.** Not urgent; the planner writes those tasks from the [requirements](/notes/requirements#pr-stack) plan.
- **Handoff questions.** Nothing in [QUESTIONS.md](/notes/handoff--questions) is still open; the grammar overlap between requirements and the library features was resolved by keeping both changes.

## Risks

- Cursor's local lane branches were stale after the planner's rebases. It says it started from a fresh `origin/main`, but rebases of its new stacks may still hit the generated files.
- Five lanes running at once will touch shared files (`src/cli.rs`, the grammar, the corpus snapshot), so expect rebase conflicts when they merge.

## Quick links

- [Current status](/notes/status), the dashboard
- [Ship plan](/notes/ship-plan)
- [Handoff state](/notes/handoff--state) and the [handoff log](/notes/handoff--log)
- Latest reports: [012 requirements](/notes/handoff--reports--012-requirements-1), [013 library features](/notes/handoff--reports--013-lib-features), [017 cold-check performance](/notes/handoff--reports--017-perf-cold-check)
- [Discussion log](/notes/log), [Decisions](/notes/decisions), [Open questions](/notes/open-questions)
- [Pull requests on GitHub](https://github.com/dxkbroom/nieve/pulls)
