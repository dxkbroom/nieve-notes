# Nieve handoff: planner and worker

This folder lets two agents work together on Nieve through files.

- **The planner** writes tasks and reviews results. It decides what to do next and checks the work.
- **The worker** (Cursor) does the coding: reads a task, implements it, runs the checks, and writes a report.

The person running both carries messages between them, or simply points each agent at this folder.

## Layout

| Path | Who writes | What |
| :--- | :--- | :--- |
| `PROTOCOL.md` | planner | The rules both sides follow. Read it first. |
| `STATE.md` | planner | Current state of the project: branches, PRs, decisions, what is in progress. |
| `tasks/NNN-name.md` | planner | One task brief per file, with goal, scope, checks and a status line. |
| `reports/NNN-name.md` | worker | The worker's report for that task. |
| `QUESTIONS.md` | both | Questions from the worker, and the planner's answers. |
| `LOG.md` | both | One line per handoff, newest last. |

## For the worker

1. Read `PROTOCOL.md`, then `STATE.md`. The overall plan is the ship plan at
   http://localhost:4317/notes/ship-plan.
2. Work in lanes. Each task has a `lane:` line, and one session per lane can run at once. Inside a
   lane, open the lowest-numbered task whose status line says `ready`.
3. Do the work as the task says.
4. Write `reports/NNN-name.md` using the template in `PROTOCOL.md`, and set the task's status line to `reported`.
5. Add a line to `LOG.md`. If the task says `next: continue`, go on to the next ready task in the
   same lane; otherwise stop and wait for the planner.
6. Open PRs as drafts in a `gh stack`. Never mark ready or merge; the planner does that.

## For the planner

1. Read new reports and check the work lightly: build, the merge gate, a skim against the design.
2. Mark the PRs ready and merge bottom-up, or write review notes for real bugs and set the task to
   `changes-requested`.
3. Write the next tasks, update `STATE.md`, add a line to `LOG.md`.
