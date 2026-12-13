# State (as of Dec 13, 2026, 1:00 AM Managua time)

## The plan

The ship plan is in the knowledge base: http://localhost:4317/notes/ship-plan
(file: `../discussion/ship-plan.md`). Read it once. In short:

- Everything designed ships except the shell (`nieve sh` is deferred, not scheduled).
- Stacks: strings `str/`, library `lib/`, run and entry points `runtime/`, VM `vm/`, host
  operations `host/`, requirements `req/`, async and the ported luastd corpus `async/`, config and
  lint `lint/`, formatter `fmt/`, tests `test/`.
- Order: now, in parallel: strings (planner), run lane, VM lane, config. After strings is on `main`
  (rebase point R1): library, requirements, formatter, lint command, tests 1 to 4. After `vm/06` and
  `req/05` (R2): async, streams, net, grants. Then tests 5 to 13, lint rules in Nieve, async corpus
  as `#[test]` files.
- The worker opens drafts in a `gh stack`; the planner marks ready and merges bottom-up once
  `cargo test`, clippy and fmt pass. Reviews are light.

## Repository

- Repo: `github.com/dxkbroom/nieve`. Local root: `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/`.
- `origin/main` is at `9e95b29` (Dec 13, ~3:35 AM): previous stacks through requirements `a5a4711`,
  then test equality #193.
- The main checkout `nieve/` belongs to the owner. Don't edit it.

## Status (Dec 13, 1:00 AM)

- **Merged by the planner on Dec 12 and 13** (each stack rebased onto the previous main, gated,
  and merged with `gh stack merge --merge`; every branch checked as an ancestor of main):
  - VM foundation #162 to #164 (005) as `70c4b82`.
  - Run command line #168 to #172 (004) as `4221825`.
  - Lint command #178 (010) as `a3df69e`.
  - Test runner #177 (011) as `f0acb67`.
  - Cold-check perf #179 (017) as `f21d03d`.
  - Library language features #180 to #186 (013) as `63d1b53`.
  - Requirements #188 to #191 (012) as `a5a4711`.
- **Rebases.** The planner rebased every stack after the VM stack and force-pushed the lane branches
  with lease. The local branches in `nieve-runtime/`, `nieve-tools/`, `nieve-test/`,
  `nieve-perf/`, `nieve-lib/` and `nieve-req/` are now stale. Start new work from a fresh
  `origin/main`. Each rebased stack ends with a planner commit that regenerates the corpus snapshot
  and, where needed, `nieve.usage.kdl`, the man page and `docs/reference/diagnostics.md`.
- **Gates.** fmt, clippy and `cargo test --workspace` passed on every stack tip. `nvim:test`,
  `site:build` and rumdl passed on the library and requirements tips. A flaky fusevm test
  fails some runs (see LOG.md, Dec 13).
- **Benchmark.** The planner's runs during merging were noisy (load 3 to 5 with other cargo jobs) and
  don't settle the question. The worker's quiet runs put the 8,000-function cold check at +0.7
  percent over the pre-strings baseline with #179. `latency_tests::large_file_report` fails on
  main too (hard limit about 286 ms, measured about 320 ms). Follow-up in LOG.md.
- **Ready now:** none. Post-merge wave fully **reported**: 008 / 009 / 014 / 015; 016 **merged**
  (#193). Open drafts: #194–#196, #198–#202, #204–#207, #209–#211.

## Lanes

| Lane | Who | Worktree | Branch prefixes | Status |
| :--- | :--- | :--- | :--- | :--- |
| strings | planner | none | `str/` | **done**, merged |
| lib | worker | `nieve-lib/` | `lib/` | 013 merged; 014 reported (#198–#202) |
| scratch | planner | `nieve-merge-check/`, `nieve-planner-rebase/` (merge gate) | `pl/` (local only) | n/a |
| plan | worker | `nieve-perf/` | `perf/` | 017 merged |
| run | worker | `nieve-runtime/` | `runtime/`, `host/` | 004 merged; 008 reported (#204–#207) |
| vm | worker | `nieve-vm/` | `vm/`, `async/` | 005 merged; 009 reported (#209–#211) |
| tools | worker | `nieve-tools/` | `lint/`, `fmt/` | 010 merged; 015 reported (#194–#196) |
| req | worker | `nieve-req/` | `req/` | 012 merged; req/05 and later not scheduled yet |
| test | worker | `nieve-test/` | `test/` | 011 merged; 016 merged (#193) |

If only one worker session runs, take the lowest-numbered ready task across lanes.

## Open PRs

- #194–#196 formatter stack (gh stack #197) — 015 `fmt/01`–`fmt/03` (drafts).
- #198–#202 library methods (gh stack #203) — 014 `lib/08`–`lib/12` (drafts).
- #204–#207 host ops (gh stack #208) — 008 `host/01`–`host/04` (drafts).
- #209–#211 VM run (gh stack #212) — 009 `vm/00` poison + `vm/04`–`vm/05` (drafts).

## In progress

None. Worker wave reported. Planner already merged #193 (016). Remaining drafts await ready +
merge. Notes: 014 still overlaps #193’s `Vec` `Equatable` (rebase); land `#209` early so other
gates can trust parallel `fusevm` again.

## Planned after strings lands on main

Update Dec 13: strings, the library language features (`lib/01` to `07`), `req/01` to `04`,
`lint/02` and `test/01` and `02` have all merged. Library methods `lib/08` to `12` (014) are in
progress.

- **Core library methods batch** (planner, `lib/`): methods for `String`, `Option`, `Result` and the
  nine bundled collections, written in Nieve; trait default bodies, effect forwarding if needed,
  operations through traits such as `Ordered`, the `Option::Some` lambda inference fix, `+=` and
  boolean toggle as methods, `pub` on new inherent methods, Rust-style field visibility, and
  integer overflow traps with `wrapping_*` and `checked_*`. Plan from task 002.
- **Requirements** `req/01..08`, **formatter** `fmt/01..05`, **lint command** `lint/02..03`,
  **tests** `test/01..04`.

## Design docs

- Strings: `language/strings/00-overview.md` to `language/strings/09-end-to-end.md`.
- Everything else: the other notes in `notes/content/` (site at http://localhost:4317; `runtime-kb` is a symlink to `notes/`). Design notes are in
  `design/`, research in `research/`, decisions and the ship plan in `discussion/`.
- luastd (host operations and the async corpus source):
  `/home/kbroom/dxkbroom/Projects/tries/2026-11-18-kbstd-lua/luastd`.

## Decisions already made

- Strings: `interpolate` takes the builder as receiver; wider provider supply; remove `Text`; opaque
  `StringBuilder` (`pub type StringBuilder;`, bundled only); `String` not iterable; reject raw
  control and bidi characters and normalize CRLF; `Display` writes into `StringBuilder`; ECMAScript
  float thresholds and `Debug` keeps `.0`; prelude adds `Char`, `Grapheme`, `Bytes`, `Display`,
  `Debug`, `debug`; evaluator `var` write-back. Use `StringIndex` for positions.
- Concurrency names: `tasks { }`, `supervised { }`, `spawn { }` returning `Task<T, E>`, requirement
  `task_scope`.
- FuseVM: keep a fork, vendored as the workspace crate `crates/fusevm` from 0.26.7.
- Shell (`nieve sh`): deferred. Don't schedule shell work.
- Grants: trust on first run by source hash. Denial is `Cause::Denied`, which `try` does not catch
  (Q6).
- Integer overflow traps by default, with explicit `wrapping_*` and `checked_*` operations (Q7).
- `public_requires_explicit` is a lint, off by default (Q8).
- Plugin lint rules from dependencies run only when listed in `lint.plugins` (Q9).
- Config file: `nieve.jsonc` (primary), `nieve.json` accepted.
- CLI command trees: usage-rs-style `#[cli::subcommands]` enums, one file is enough.
- Lint: `nieve check` and `nieve lint`, no separate analyze.
- Requirements: mandatory only for the first version; optional requirements later.
- Tests: durations are `Duration`; matcher library deferred; coverage worth exploring;
  property-based testing and a fake-data library wanted.
