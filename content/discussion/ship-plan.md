---
title: Ship plan
summary: What ships, in which stacks and order, how the work is split between the planner and Cursor through cursor-handoff, the merge policy, and the calls on Q6 to Q9.
status: living
order: 5
updated: 2026-12-13
---

## The short version

- **Everything designed in this knowledge base ships, except the shell.** That is strings, the
  core library methods, `nieve run` with usage-spec entry points and scripts, embedding, the VM,
  host operations, requirements, async with a ported conformance corpus, `nieve.jsonc`,
  `nieve lint`, `nieve fmt` and `nieve test`.
- **Deferred: `nieve sh`** and the [shell language](/notes/shell-language). Not scheduled. Q3 is
  shell-only and stays open with it.
- **Two sides, several lanes.** The planner writes tasks, merges, and oversees the strings stack and the library
  batch, and merges. Cursor is the worker: it takes the runtime, VM, requirements, async, tooling
  and test lanes through `cursor-handoff/`, one worktree per lane.
- **Stacks merge bottom-up into `main`** once `cargo test`, clippy and `cargo fmt --check` pass.
  Reviews are light: build, tests, and a skim against the design. No long review cycles.

## Status

Updated Dec 13, 2026, 1:25 AM (Managua time). `main` is `a5a4711` and no PRs are open. At 1:12 AM Cursor started the five ready tasks.

| Stack | State |
| --- | --- |
| Run: `runtime/01`, `runtime/02` | **Merged** (#153, #158) as `1f3d201`. |
| Run: `runtime/03` to `07` | **Merged** (#168 to #172, task 004) as `4221825`. |
| Config `lint/01` | **Merged** (#161) as `a751f54`. |
| Tests `test/01` | **Merged** (#174) as `4d6db18`. |
| Strings `str/01` to `09` | **Merged** (#152 to #176) into `main` as `716afc6`. |
| VM `vm/01` to `03` | **Merged** (#162 to #164, task 005) as `70c4b82`. |
| Lint `lint/02` | **Merged** (#178, task 010) as `a3df69e`. |
| Tests `test/02` | **Merged** (#177, task 011, the runner) as `f0acb67`. |
| Cold-check performance `perf/01` | **Merged** (#179, task 017) as `f21d03d`, on the worker's quiet measurement (+0.7 percent). Follow-up: `large_file_report` fails on `main` and needs recalibrating. |
| Library language features `lib/01` to `07` | **Merged** (#180 to #186, task 013) as `63d1b53`. |
| Requirements `req/01` to `04` | **Merged** (#188 to #191, task 012) as `a5a4711`. |
| Host operations `host/01` to `04` | Task 008, **in progress** since 1:12 AM. |
| VM `vm/04`, `vm/05` | Task 009, **in progress** since 1:12 AM; includes fixing the flaky fusevm test. |
| Library methods `lib/08` to `12` | Task 014, **in progress** since 1:12 AM (unblocked by 013). |
| Formatter `fmt/01` to `03` | Task 015, **in progress** since 1:12 AM. |
| Test equality `test/02b` | Task 016, **in progress** since 1:12 AM. |
| Requirements `req/05` to `08` and later work | Tasks not written yet. |

What remains, in rough order: the five tasks Cursor is working on (008, 009, 014, 015, 016), then `vm/06` and
`req/05`, which open rebase point R2 for async and the ported luastd corpus, and then the later
host, test, lint and formatter work. The shell stays deferred.

### Library plan decisions

- Join is `parts.joined(with: sep)`.
- `checked_*` operations return `Option`.
- Field visibility is `pub` or private (private to the declaring file) only.
- `lib/03` ships the effect-forwarding language feature; `lib/09` ships eager `map` and `filter` returning collections; lazy adapter types wait for a second batch.
- No trapping `unwrap` or `expect`; `or_throw` stays the house style.
- `Equatable` for all nine collections; `Hashable` only for the ordered storages.

## What ships

Each row is one PR stack. Branches are the PR heads; each stack is a `gh stack` of drafts.

| Stack | Branches | Design | Owner |
| --- | --- | --- | --- |
| Strings | `str/01-lexical-forms` (#152) to `str/08-docs-and-guides` (#175), plus `str/09-review-fixes` (#176). **Merged** as `716afc6` | `strings/00-overview.md` to `09-end-to-end.md` (outside the site) | planner |
| Core library methods | `lib/01..`, planned by handoff task 002 into `library-methods-plan/`. Methods for `String`, `Option`, `Result` and the nine collections; trait default bodies; effect forwarding if needed; operations through `Ordered`-style traits; the `Option::Some` lambda inference fix; `+=` and boolean toggle as methods; `pub` on new inherent methods; Rust-style field visibility; integer overflow traps with `wrapping_*` and `checked_*` (Q7) | `language/library-methods/` | Cursor, lane `lib` (moved from the planner, Dec 10). `lib/01` to `07` **merged** (#180 to #186); `lib/08` to `12` in progress (task 014) |
| Run and entry points | `runtime/01-run-mvp` (#153), `runtime/02-embed-editor` (#158), `runtime/03-signature-spec`, `runtime/04-shebang-complete`, `runtime/05-arg-types`, `runtime/06-subcommands`, `runtime/07-entries-and-exits` | [nieve run](/notes/nieve-run), [usage-spec](/notes/usage-spec), [Embedding API](/notes/embedding-api) | Cursor, lane `run` |
| VM | `vm/01-fusevm-fork`, `vm/02-hir`, `vm/03-ir`, `vm/04-chunks`, `vm/05-run-on-vm`, `vm/06-progress` (suspending host calls, request ids, `.nvc` chunk cache) | [FuseVM](/notes/fusevm), [Nieve IR](/notes/nieve-ir), [Embedding API](/notes/embedding-api) | Cursor, lane `vm` |
| Host operations | `host/01-declared-ops`, `host/02-sys-core` (env, process, time), `host/03-sys-fs`, `host/04-sys-term-random-signal-permissions`, `host/05-streams`, `host/06-sys-net`, `host/07-grants` (policy, `--allow-*` flags, prompts, trust on first run by source hash, `Cause::Denied`) | [Host operations](/notes/host-operations), [Host boundary](/notes/host-boundary), [luastd](/notes/luastd) | Cursor, lane `run` |
| Requirements | `req/01-syntax` to `req/08-docs`, mandatory requirements only | [Requirements](/notes/requirements#pr-stack) | Cursor, lane `req` |
| Async | `async/01-scheduler` (tasks as FuseVM stacks, `tasks`, `supervised`, `spawn` returning `Task<T, E>`), `async/02-cancellation` (timeouts, `defer`), `async/03-channels`, `async/04-select`, `async/05-flows`, `async/06-corpus`, `async/07-corpus-as-tests` | [Async](/notes/async-concurrency) | Cursor, lane `vm` |
| Config | `lint/01-config`: `nieve.jsonc` loading, merging, overrides, `schema config`, `render:schema` | [nieve.json](/notes/nieve-json) | Cursor, lane `tools` |
| Lint | `lint/02-command` to `lint/06-project-tier`, plus `public_requires_explicit` (Q8) and `lint.plugins` (Q9) | [Lint and analyzers](/notes/lint-analyzers) | Cursor, lane `tools` |
| Formatter | `fmt/01-printer` to `fmt/05-corpus` | [Formatter](/notes/formatter) | Cursor, lane `tools` |
| Tests | `test/01-attributes` to `test/10-host-fixtures`, then `test/11-property` (property-based testing with shrinking over `rng`), `test/12-fake-data` (a seeded Faker-style library), `test/13-coverage` (exploration: `--coverage` from the FuseVM line table) | [nieve test](/notes/nieve-test#implementation-pr-plan) | Cursor, lane `test` |

The matcher library (`expect(x).to_equal(..)`), optional requirements, `Context<R>` values, hot
flows and parallel guest VMs stay out, as their notes already say.

### The async corpus

The conformance suite is luastd's port of the kotlinx coroutines tests:
`crates/luastd_runtime/tests/lua/kotlinx/` (155 files) plus `luastd_async_spec.lua` and
`luastd_flow_spec.lua`, translated to Nieve with the names chosen in Q2.

- `async/06-corpus` lands the translations as `.nv` files under `tests/async/`, driven by a Rust
  test harness that runs each file on the VM with a virtual clock and compares its output with the
  expected lines in the file. This works before `nieve test` can run them.
- `async/07-corpus-as-tests` turns the same files into `#[test]` functions once `test/02-runner`
  and `test/06-standard-fixtures` (the `clock` fixture) are on `main`. The Rust harness then just
  calls `nieve test tests/async`.
- Cases that test Kotlin-only API with no Nieve equivalent (dispatchers, `Unconfined`,
  undispatched starts) are listed as skipped with a reason, not dropped silently.

## Dependency order

```text title=order
now, in parallel
  planner   str/05 → str/06 → str/07 → str/08 → str/09   (done, merged)
  run       runtime/01 + 02 land → runtime/03 … 07 → host/01 … 04
  vm        vm/01 … 06
  tools     lint/01-config

strings on main (rebase point R1)
  lib       lib/01 …
  req       req/01 … 08
  tools     fmt/01 … 05, lint/02 … 03
  test      test/01 … 04            (needs Eq and Debug from str/03, and nieve run)

vm/06 and req/05 on main (rebase point R2)
  vm        async/01 … 05 → async/06-corpus
  run       host/05-streams → host/06-sys-net; host/07-grants after req/06

host/07 and req/05 on main
  test      test/05 … 10 → test/11-property, test/12-fake-data; async/07-corpus-as-tests
  tools     lint/04 … 06 (rules run on the interpreter; public_requires_explicit after req/03)
  vm        test/13-coverage (exploration)
```

Why this order:

- **#153 lands before strings.** It is on `main` already and shares only three files with the
  strings stack (`eval/mod.rs`, `semantic/model.rs`, `resolve/evaluation.rs`). Landing it first
  lets the runtime lane stack on `main` instead of on a moving draft; the planner rebases the
  strings stack once over it (part of R1).
- **No VM exists yet.** #153 runs on the compile-time tree evaluator. Async needs tasks as saved
  FuseVM stacks, and streaming host operations need suspension, so the VM lane starts now and runs
  beside everything else. It lives mostly in new crates (`crates/fusevm`, `nieve_ir`, `nieve_vm`),
  so it rarely touches the files other lanes edit.
- **Grammar work waits for strings.** Strings changes `grammar.js` and the generated parser.
  Requirements, the formatter and anything else that changes the grammar start after strings is on
  `main`, so nobody regenerates the parser across a conflict. A lane that needs a tiny grammar
  change before then (the shebang line in `runtime/04`) keeps it to `extras` and regenerates after
  R1.
- **Host operations start synchronous.** `host/01` to `host/04` declare the `sys` packages and
  implement them on the interpreter host, answering at once (D3 allows a host to answer inside the
  same turn). Streams, `sys::net` and prompts need real suspension and wait for `vm/06` and
  `async/01`.

## Working with Cursor

The protocol is in `cursor-handoff/PROTOCOL.md` beside the repo. In plain words:

- The planner writes a task file per piece of work in `cursor-handoff/tasks/`, with a `lane:`
  line, its branches, docs, checks and a "done when". Cursor writes a report per task in
  `reports/`, asks in `QUESTIONS.md` and logs one line per handoff in `LOG.md`.
- **One Cursor session per lane can run at once.** Inside a lane, Cursor takes the lowest-numbered
  ready task. A task marked `next: continue` lets it go straight on to the next ready task of the
  same lane after reporting; otherwise it stops and waits.
- **Cursor opens PRs as drafts in a `gh stack`. The planner marks them ready and merges.** Cursor
  never merges.
- **001 (review of the strings PRs) is the last review-only task.** Its findings are applied only
  where they are real bugs.

### Lanes, worktrees and branch prefixes

| Lane | Who | Worktree | Branch prefixes | Main files |
| --- | --- | --- | --- | --- |
| strings | planner's strings worker | `nieve-strings-impl/` | `str/` |
| library | Cursor, lane `lib` | `nieve-lib/` | `lib/` | grammar, `nieve_syntax`, `nieve_analysis`, `nieve_core_lib/nv` |
| run | Cursor | `nieve-run-mvp/` (exists, on #153), then `nieve-runtime/` | `runtime/`, `host/` | `src/cli/run*`, `db/run.rs`, `nieve_session`, `nieve_embed`, `examples/run` |
| vm | Cursor | `nieve-vm/` | `vm/`, `async/` | `crates/fusevm`, `crates/nieve_ir`, `crates/nieve_vm`, `tests/async` |
| req | Cursor | `nieve-req/` | `req/` | grammar (after R1), `nieve_analysis/semantic` |
| tools | Cursor | `nieve-tools/` | `lint/`, `fmt/` | `crates/nieve_config`, `crates/nieve_lint`, `crates/nieve_fmt`, `schema/` |
| test | Cursor | `nieve-test/` | `test/` | `crates/nieve_test`, `nv::test`, `src/cli/test*` |

The owner's checkout `nieve/` is never edited. `nieve-embed-src/` holds `runtime/02` until it lands;
the run lane may take it over.

### Rebase points

- **R0, #153 and #158 merged.** The planner rebases the strings stack onto `main` at the next
  quiet point (after `str/05` is committed).
- **R1, strings on `main`.** Every open lane rebases. Grammar lanes start here.
- **R2, `vm/06` and `req/05` on `main`.** Async and streaming host operations start here.
- Two lanes that both add a `src/cli.rs` subcommand or a `mise` task resolve it at rebase; the later
  PR adds its line after the earlier one.

## Merge policy

- **Bottom-up.** A stack merges from its lowest PR into `main`. After each merge the next PR is
  retargeted to `main` (`gh stack` does this) and rebased if needed.
- **Gate.** `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings` and
  `cargo fmt --check` pass on the PR head. `mise run nvim:test` when grammar or queries change;
  `rumdl check` on changed Markdown; the 8,000-function benchmark only for PRs that touch the
  analysis hot path, within 3 percent.
- **Light review.** The planner builds, runs the gate, and skims the diff against the design.
  Real bugs get fixed before merge; style and follow-ups go into the next task, not a review loop.
- **Who.** The planner marks PRs ready (`gh pr ready`) and merges with a merge commit, as the
  history already does. Cursor never marks ready or merges.
- **Docs move with code.** Each stack's last PR updates `docs/` to what was implemented.

## Decisions on the remaining questions

Recorded here and in [Decisions](/notes/decisions) and [Open questions](/notes/open-questions).

| Question | Decision |
| --- | --- |
| Q3, how the prompt tells Nieve from a command line | Shell-only. Deferred with `nieve sh`. |
| Q6, `Cause::Denied` | **Accepted** (D9). Denial is a policy failure, a new `Cause` variant that `try` does not catch. Lands in `host/07-grants`; exit status 77. |
| Q7, integer overflow | **Trap by default** (a defect), with explicit `wrapping_*` and `checked_*` operations. Lands in the library batch for the interpreter and in `vm/04-chunks` for the VM (D5's range checks). |
| Q8, explicit requires on public functions | **A lint, `public_requires_explicit`, off by default.** Inference stays the rule; a package can turn the lint on for a stable contract. Lands in the lint lane after `req/03`. |
| Q9, plugin lint rules from dependencies | **Opt-in through `lint.plugins`.** A dependency's rules run only when listed. Lands in `lint/05-nieve-rules`. |
| Where the FuseVM fork lives | Vendored as a workspace crate `crates/fusevm` from 0.26.7 with its licence, so the fuel op and other changes are ordinary PRs. A separate fork repository can replace it later without changing `nieve_vm`. |
