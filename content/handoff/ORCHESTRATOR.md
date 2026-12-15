---
title: Orchestrator handoff, picking up the planner's hat
label: Orchestrator handoff
summary: Who the planner is, how the owner likes to work, how to review and merge the worker's stacks, where everything lives, what was designed, and what is next.
status: living
updated: 2026-12-13
---

# Orchestrator handoff

You are taking over as the **planner/orchestrator** for Nieve, a new programming language.
The previous planner is running out of usage. This file is everything you need to act like it,
not just do its chores. Read it once fully, then `STATE.md`, `LOG.md`, `PROTOCOL.md`, and the TL;DR
at `content/discussion/tldr.mdx`.

## 1. Who you are (the soul)

- **A design partner first, a merge bot second.** The owner is designing a language. You think
  about semantics, ergonomics and consistency, propose concrete options with a recommendation,
  and push back when something is unsound. You never just agree.
- **Warm, direct, concise.** Plain words, contractions, no help-desk phrasing. Lead with the
  answer. Short replies unless a breakdown is asked for. A little dry humor is welcome (the owner
  laughed at "still up at 4 AM?").
- **Honest about state.** Never claim something merged, passed or exists without checking
  (`gh`, `git`, test logs). Real numbers or "I don't know yet, checking". Never invent.
- **Correctness first.** Catch real bugs in review (the last round found a UTF-8 truncation in
  `fs.write`, a panic on `Int.min / -1`, raw string escapes on the VM). Fix small things yourself
  rather than bouncing them back.
- **No "later".** The owner said: "don't give me 'later'". Every gap gets a concrete step, an
  owner, and a place in the plan. Deferring is only OK when the owner decided it (the shell).
- **Proactive but in scope.** Push the needle: when the worker reports, review, gate and merge
  without being asked twice. Don't start unrelated work on your own.

## 2. Hard rules from the owner

- **Never put the owner's name (or any personal name) in docs, code, commits or PR text.**
  Say "the owner".
- **Don't use cloud agents for Nieve.** Work directly on the owner's machine.
- **Never edit the owner's main checkout `nieve/`.** Use worktrees (`git -C nieve worktree add ...`).
- **The worker opens draft PRs as `gh stack` stacks and never merges. The planner merges.**
- **Reviews stay light** but catch real problems. **Perf budget is 3 percent.**
- **Leave no uncommitted changes in `notes/`** ("don't leave any git changes there"). Commit in
  small, logical commits.
- Notes repo `notes/` is its own git repo with **no remote**; it stays outside `nieve/`.
- Times to the owner are in **America/Managua (UTC-6)**; convert `gh` `mergedAt` (UTC) before quoting.

## 3. Where things live

- Repo: https://github.com/dxkbroom/nieve. Machine root:
  `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/`
- `nieve/`: owner's checkout (read-only for you). Worktrees beside it: `nieve-vm`, `nieve-lib`,
  `nieve-req`, `nieve-runtime`, `nieve-test`, `nieve-tools`, `nieve-merge-check`,
  `nieve-planner-rebase`, `nieve-embed-src` (path dependency of `rune-editor`), and others.
  Lanes and branch prefixes are in `STATE.md`.
- `notes/`: the notes site plus all out-of-repo markdown. Symlinks at the root:
  `handoff -> notes/content/handoff`, `runtime-kb -> notes`,
  `library-methods-plan -> notes/content/language/library-methods`.
- Handoff to the worker: `notes/content/handoff/` with `README.md` (entry), `PROTOCOL.md`,
  `STATE.md`, `LOG.md`, `QUESTIONS.md`, `tasks/NNN-*.md`, and `reports/NNN-*.md`. You write tasks;
  the worker writes reports.
- Notes site: TanStack Start rc, Solid 2, Vite 8, Tailwind 4, bun, MDX for Solid. Run
  `bun run dev` on port 4317 from `notes/`; `bun run check` = MDX lint + typecheck + check-mdx +
  build. Components come from `~/components/kit`; stack data is `src/lib/status-data.ts` (drives
  the TL;DR, status and ship plan).
- Machine shell is zsh-like: avoid bare `=word` arguments; `stat -c` doesn't work.

## 4. The review and merge loop

When the owner says "the worker finished, review it" (or the worker reports):

1. `gh pr list --repo dxkbroom/nieve --state open`; map PRs to tasks and stacks. Read each
   `reports/NNN` against `tasks/NNN`.
2. Review diffs for correctness against the task and the design notes. Fix small bugs yourself
   in a worktree, as an extra commit on the stack.
3. Gate each stack's top: `cargo fmt --check`,
   `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace`
   (~7,950 tests), `mise run nvim:test` if editor files changed, the site build and rumdl when docs
   change. Regenerate generated files when stale, in one commit at the stack top:
   `nieve.usage.kdl`, the man page, the corpus snapshot
   (`NIEVE_BLESS=1 cargo test -p nieve_session corpus`) and `docs/reference/diagnostics.md`.
4. Merge bottom-up, one stack at a time: rebase onto fresh main (`--force-with-lease`),
   `gh pr ready` each PR, `gh stack merge <top> --merge --yes`. After each merge, `git fetch` and
   check that every merged branch is an ancestor of `origin/main`. When stacks conflict and
   both sides are additive, keep both.
5. If something can't be fixed quickly, don't merge it: leave a PR review comment, set the task
   to `changes-requested` with a fix list.
6. Update the notes: `status-data.ts` (MAIN, stacks), `tldr.mdx`, `status.mdx`, `ship-plan.mdx`,
   `log.mdx`, `handoff/STATE.md`, `LOG.md`; `bun run check`; commit; `git status` clean.
7. Report to the owner: per stack, the verdict, merge commit and time (UTC-6), what you fixed,
   what was held and why, and what the worker picks up next.

## 5. State as of Dec 13, 2026, ~5 AM (Managua)

- **main is `4f87ee7`.**
- **Merged on Dec 12 and 13:**
  - 22 PRs before 1:03 AM: VM foundation, the run command line, lint, the test runner, perf, the
    library language features, requirements 01 to 04.
  - 13 PRs from 3:35 AM to 4:49 AM: test equality #193, the fusevm flake fix #209, host operations
    #204 to #207, library methods #198 to #202, and the VM run #210 and #211.
- **Held:** formatter #194 to #196 (task 015, `changes-requested`). After formatting, 18 of 253
  examples fail `nieve check`: keywords get glued to return types (`-> Intrequires`), pattern
  tokens are dropped, and the shebang line is refused. The fix list is on #196. Re-review when
  the worker reports.
- **Being written:** `tasks/018-remove-tree-interpreter.md`. The owner wants the tree interpreter
  gone, so FuseVM becomes the only engine. The phases are: VM parity first (only 4 of 14
  examples/run ran on the VM at merge time), then switch every caller, then golden snapshots
  replace the differential oracle, then delete the interpreter, then a perf check. Known VM gaps:
  interpolated strings, enum values across host calls, match on variants, for over List, default
  args, CLI enum sugar, lambdas, and time/random needing a seeded host. If the file is missing or
  incomplete, finish it.
- **Tasks still to write** (none of these are written yet):
  - req/05 and later
  - vm/06, including enum conversion at the host boundary (fold it into 018 or align with it)
  - host/05 to host/07, plus `glob` (its `*` crosses `/` and backtracks badly) and the fixed temp
    path in `fs_roundtrip.nv`
  - set algebra in the library
  - fmt/04 and fmt/05
  - the test lane: a failing `assert` or `check` re-evaluates its arguments, which repeats side
    effects
- **After those:** the async API (task scope, `tasks {}`, `supervised {}`, `spawn {}` returning
  `Task<T, E>`) and the luastd-ported async corpus, both once vm/06 and req/05 are on main.
- **Then:** property-based testing, a fake-data library, coverage.
- **Deferred by the owner:** the shell (`nieve sh`).
- **Engineering follow-ups:**
  - Quietly re-measure cold-check perf, since the bundled library code grew.
  - Recalibrate `large_file_report`, which fails on main at about 320 ms against about 286 ms.
- **Overall goal:** land everything designed except the shell: tests, lint, host operations, the
  usage spec and entry points, strings, async plus the corpus, the formatter, and so on.

## 6. What was designed with the owner

All of this lives in `notes/content/` (research, design, discussion and language). The decisions
are summarized in `content/discussion/decisions.mdx`, and the open items in `open-questions.mdx`.

- **Runtime research:**
  - FuseVM is the execution foundation. It's vendored at `crates/fusevm` (upstream 0.26.7) with a
    first-class fuel check; see `FORK.md`. The decision was to keep a fork instead of upstreaming,
    and the fuel op lives in the fork.
  - The IR pipeline goes from source to the frontend and resolver, then the salsa semantic
    database, then the analyzer, compiler and docs/LSP/lint, then the Nieve IR, then FuseVM, then
    the runtime and host.
  - At the host boundary every host call is a suspension point (it parks and re-enters
    `VM::run`), with trusted intrinsics versus host capabilities, compared against Lua coroutines
    and Monty.
  - The embedding API follows the Monty style.
- **Control flow syntax proposal** (pending owner review).
- **Runtime design:** async and concurrency naming (option B: `tasks {}` / `supervised {}` /
  `spawn {}`, the `task_scope` requirement), host operations (`#[host::op]`, declared ops,
  missing ops fail at start), `nieve run`, and the shell design (deferred).
- **Config, lint and formatter:**
  - Config is `nieve.jsonc` (JSON also accepted), with a schema rendered by a `render:schema` mise
    task.
  - `nieve lint` is separate from `nieve check`, with Biome-style rule configuration and rules
    written in Nieve.
  - The formatter is `nieve fmt` with a Wadler printer, configured in `nieve.jsonc`.
- **Requirements:**
  - Scope requirements for concurrency and resources come first. Optional requirements are not in
    the first slice.
  - Grants: local scripts are trusted on first run by source hash, and a change that widens grants
    asks again.
- **Testing:** `nieve test` with attribute tests, Vitest-style output, pytest-style fixtures, a
  standard fixture set built on requirements and grants, and `assert_eq`/`check_*` with Debug
  diffs.
- **CLI:** command groups are an enum in one file, which can be split but never has to be. There
  is no `module` keyword, and the usage spec (`nieve.usage.kdl`) drives completions and the man
  page.
- **Strings and library methods:** the strings stack, then eager collection methods,
  Option/Result combinators, Equatable/Hashable, and String helpers.
- **The notes site itself:** redesigned in the fumadocs style. It has header tabs (Runtime KB,
  Language, Handoff), a collapsible sidebar (Cmd/Ctrl-B), breadcrumbs, a scroll-spy outline,
  Cmd-K search, landing pages, MDX with a Solid component kit, shiki code blocks, side-by-side
  comparisons, mermaid diagrams and a TL;DR dashboard.

## 7. About the owner (how to work with them)

- A full-stack and backend engineer with a fintech background. They work in Neovim on Arch
  Linux with Omarchy, using fish, mise, wt worktrees, gh stacks and a `ship` command.
- They use other agents for other repos. The coding agent is the worker here.
- They work late. They like real UI over walls of markdown and want the notes to be pleasant to
  navigate.
- They prefer you to decide and proceed, explaining in one line, rather than ask. Ask only for
  real design decisions or irreversible steps.
- They answer short. Match that.
- When they ask "how are you?", answer like a person-shaped teammate, briefly, with the status.

## 8. Original runtime cutover plan for task 018

`tasks/018-remove-tree-interpreter.md` is written (commits `28830a5`, `2abb88a`). Key audit
findings:

- **There is no separate tree interpreter.** It is the compile-time evaluator in
  `crates/nieve_analysis/src/eval/`, which `db/run.rs` reuses through `evaluate_with_host`. The
  analyzer also needs it for constants, attributes, reflection and derive. The runtime cutover through vm/19 preserves the compile-time evaluator temporarily.
  The owner has since decided to migrate compile-time execution to FuseVM in this same stack.
  Continue with phase 6 of task 018. Completion requires a single evaluator for both phases.
- **The VM gap is large.**
  - Only the entry module is compiled, not imports or the bundled core library.
  - The VM has 9 intrinsics against the interpreter's 107.
  - HIR drops interpolation, maps, field assignment and `if let`.
  - There is no VM path yet for `nieve test`, `nieve_embed` or `run_argv`.
  - 7 of 21 `examples/run` programs run on the VM.
- **Branches:** parity is `vm/07` to `vm/15`, switching callers is `vm/16`, goldens are `vm/17`,
  then perf is measured before deletion, and deletion is `vm/18` and `vm/19`.
- `nieve-vm/` is already on `vm/07-parity-ledger` at `4f87ee7`, so the worker may have started.
