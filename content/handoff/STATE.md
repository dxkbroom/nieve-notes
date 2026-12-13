# State (as of Dec 13, 2026, 4:55 AM Managua time)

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
- `origin/main` is at `4f87ee7` (Dec 13, 4:49 AM): everything through requirements `a5a4711`, then
  test equality, the fusevm flake fix, host operations, library methods and the VM run stack.
- The main checkout `nieve/` belongs to the owner. Don't edit it.

## Status (Dec 13, 4:55 AM)

- **Merged by the planner on Dec 13, early morning** (bottom-up, gated with fmt, clippy and the full
  `cargo test --workspace` including fusevm, every branch checked as an ancestor of main):
  - Test equality #193 (016) as `9e95b29` at 3:35 AM.
  - fusevm lock-poison fix #209 (009, `vm/00`) as `e9de52d` at 3:51 AM. Parallel fusevm runs are
    clean again (3 of 3 runs, 5,747 tests each).
  - Host operations #204 to #207 (008) as `4cd05de` at 4:11 AM, plus a planner fix: `fs.write` and
    `fs.append` cast each character to a byte, so text above U+00FF was silently truncated on disk.
    They now refuse such characters, and new `fs.write_text` and `fs.append_text` write UTF-8.
  - Library methods #198 to #202 (014) as `06ecfe9` at 4:14 AM. The planner dropped the duplicate
    `Equatable for Vec` that #193 had added, keeping the library's version (which also adds `Hashable`).
  - VM run #210 and #211 (009) as `4f87ee7` at 4:49 AM, plus a planner fix: HIR kept string literals
    in source spelling and the VM only undid two escapes, so `\u{..}`, `\t` and `\\` printed raw; HIR
    now holds the decoded value and interpolated strings lower as unsupported. Integer divide and
    remainder now fail with an overflow for `Int.min / -1` instead of panicking, and `run --vm` runs
    the missing-host-op preflight. The new host examples are on the differential SKIP list with reasons.
- **Earlier merges (Dec 12 and 13, night):** VM foundation (005) `70c4b82`, run command line (004)
  `4221825`, lint (010) `a3df69e`, test runner (011) `f0acb67`, cold-check perf (017) `f21d03d`,
  library language features (013) `63d1b53`, requirements (012) `a5a4711`.
- **Held: the formatter, #194 to #196 (015).** Gate green, but `nieve fmt` changes the meaning of valid
  programs: over the 253 valid examples it is idempotent, yet 18 files that pass `nieve check` fail it
  after formatting (keywords glued to return types, such as `Intrequires` and `Stringwhen`; dropped
  pattern tokens), and a file with a shebang line is refused. Review comment on #196; follow-up in
  task 015.
- **Rebases.** The planner rebased every merged stack and force-pushed the lane branches with lease.
  Local branches in the lane worktrees are stale; start new work from a fresh `origin/main`.
- **Benchmark.** None of the merged stacks change the checker or resolver query shape (the library
  stack adds bundled Nieve code and intrinsic names). No quiet benchmark run this round.
  `latency_tests::large_file_report` still needs recalibrating (follow-up from Dec 13).

## Lanes

| Lane | Who | Worktree | Branch prefixes | Status |
| :--- | :--- | :--- | :--- | :--- |
| strings | planner | none | `str/` | **done**, merged |
| lib | worker | `nieve-lib/` | `lib/` | 013 and 014 merged; set algebra is the next lib task |
| scratch | planner | `nieve-merge-check/`, `nieve-planner-rebase/` (merge gate) | `pl/` (local only) | n/a |
| plan | worker | `nieve-perf/` | `perf/` | 017 merged |
| run | worker | `nieve-runtime/` | `runtime/`, `host/` | 004 and 008 merged; host/05 and later not written yet |
| vm | worker | `nieve-vm/` | `vm/`, `async/` | 005 and 009 merged; **018 ready** (remove the tree interpreter, `vm/07` to `vm/19`); vm/06 (Progress) not written yet |
| tools | worker | `nieve-tools/` | `lint/`, `fmt/` | 010 merged; **015 changes requested** (#194 to #196) |
| req | worker | `nieve-req/` | `req/` | 012 merged; req/05 and later not written yet |
| test | worker | `nieve-test/` | `test/` | 011 and 016 merged |

If only one worker session runs, take the lowest-numbered ready task across lanes.

## Open PRs

- #194 to #196, the formatter (gh stack #197), task 015: changes requested, see the review on #196
  and the review notes in tasks/015-formatter.md.

## In progress

None. 015 is back with the worker (status `changes-requested`). The planner writes the next tasks:
req/05 and later, vm/06, host/05 and later, set algebra, fmt/04 and fmt/05.

## Ready for the worker

- **018 Remove the tree interpreter** (lane vm, `tasks/018-remove-tree-interpreter.md`): VM parity,
  switch every caller, golden snapshots, delete the runtime interpreter (the compile-time evaluator stays),
  perf check within 3 percent. It absorbs the host enum value item of the old vm/06 plan; the Progress
  protocol and chunk cache stay in vm/06.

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
