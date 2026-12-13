# State (as of Dec 10, 2026, 2:00 PM Managua time)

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
- `origin/main` is at `716afc6` (strings stack merged on top of #153, #158, #161, #174).
- The main checkout `nieve/` belongs to the owner. Don't edit it.

## Status (Dec 10, 2:00 PM)

- **Merged by the planner:** #153 and #158 as `1f3d201`, #161 as `a751f54`, #174 as `4d6db18`, then the whole strings stack: #152 as `b269301`, #154 #156 #157 #160 #166 as `4bd3ff1`, #167 as `de0e539`, #175 as `4457b02`, #176 (`str/09-review-fixes`) as `716afc6`. Main is `716afc6`.
- **Gate on the top of the strings stack (bca1fa4, same tree as merged):** fmt, clippy, `cargo test --workspace` (469 passed, 0 failed, 4 ignored), `mise run nvim:test`, `rumdl`, `mise run render` (clean), `mise run site:build` all pass. The 8,000-function benchmark is slower than before strings: cold check +6.5 to +8.6 percent, edits +3 to +8 percent; accepted, follow-up task 017.
- **Strings worktree:** the strings branches were rebased by GitHub's stack merge and by the planner (for #167, #175, #176, force-pushed with lease, tree unchanged). `nieve-strings-impl/` is stale and may be removed. The strings lane is finished.
- **Run stack #168 to #172 (004):** still on `a751f54`, not rebased. Conflicts with the new main. 004 stays changes-requested.
- **VM stack #162 to #164 (005):** still on `142b3eb`, not rebased. 005 stays changes-requested.
- **Unblocked by strings:** 012 (req/01-04), 013 (lib/01-07), 015 (fmt/01-03, after 010), 016 (test/02b), and 017 (perf). 014 (lib/08-12) waits for 013.
- No Cursor reports since 007; all open Cursor lanes need a session to pick up tasks.

## Lanes

| Lane | Who | Worktree | Branch prefixes | Status |
| :--- | :--- | :--- | :--- | :--- |
| strings | planner | none | `str/` | **done**, merged |
| lib | worker | `nieve-lib/` | `lib/` | 013 ready, 014 blocked on 013 |
| scratch | planner | `nieve-merge-check/` (merge gate reruns) | none | n/a |
| plan | worker | `nieve-perf/` | `perf/` | 017 ready |
| run | worker | `nieve-runtime/` (`nieve-run-mvp/` and `nieve-embed-src/` are merged, free to remove) | `runtime/`, `host/` | 003 merged; 004 changes-requested (rebase); 008 queued |
| vm | worker | `nieve-vm/` | `vm/`, `async/` | 005 rebase requested (twice); 009 ready |
| tools | worker | `nieve-tools/` | `lint/`, `fmt/` | 006 merged; 010 ready; 015 (fmt) ready after 010 |
| req | worker | `nieve-req/` | `req/` | 012 ready |
| test | worker | `nieve-test/` | `test/` | 011, then 016 ready |

If only one worker session runs, take the lowest-numbered ready task across lanes.

## Open PRs

| PR | Branch | Base | What |
| :--- | :--- | :--- | :--- |
| #168 to #172 | `runtime/03` to `runtime/07` | `main` stack | run lane CLI work (task 004, rebase requested) |
| #162 | `vm/01-fusevm-fork` | `main` | FuseVM 0.26.7 vendored with a fuel op (rebase requested) |
| #163 | `vm/02-hir` | #162 | HIR per checked body |
| #164 | `vm/03-ir` | #163 | Nieve IR with a textual dump |

All are drafts. Merged so far: see Status. The run and VM stacks rebase onto `716afc6`.

## In progress

- **Strings stack**, worktree `nieve-strings-impl/`, branch `str/05-typed-interpolation`, on top of
  #157. Still to do: finish `str/05`, then `str/06-evaluator`, `str/07-tooling`,
  `str/08-docs-and-guides`. **This worktree is busy. Don't touch it.**

## Planned after strings lands on main

- **Core library methods batch** (planner, `lib/`): methods for `String`, `Option`, `Result` and the
  nine bundled collections, written in Nieve; trait default bodies, effect forwarding if needed,
  operations through traits such as `Ordered`, the `Option::Some` lambda inference fix, `+=` and
  boolean toggle as methods, `pub` on new inherent methods, Rust-style field visibility, and
  integer overflow traps with `wrapping_*` and `checked_*`. Plan from task 002.
- **Requirements** `req/01..08`, **formatter** `fmt/01..05`, **lint command** `lint/02..03`,
  **tests** `test/01..04`.

## Design docs

- Strings: `language/strings/00-overview.md` to `language/strings/09-end-to-end.md`.
- Everything else: `runtime-kb/content/` (site at http://localhost:4317). Design notes are in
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
