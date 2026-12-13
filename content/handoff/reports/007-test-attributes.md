# Report for 007 Test lane: `#[test]` attributes, discovery and `nieve test --list`

## Result
Partly done: implementation is on `test/01-attributes` in worktree `../nieve-test/`, rebased onto
`origin/main` `a751f54` (after #161), gate green. Opening the draft PR failed repeatedly with
GitHub HTTP 500 / GraphQL errors; the branch is pushed.

## Changes
- Worktree: `../nieve-test/`, branch `test/01-attributes` (gh stack on `main`).
- Commit: `b95360b` — Add nv::test attributes, discovery, and nieve test --list.
- Remote: `origin/test/01-attributes` at `b95360b`.
- PR: **not created** (blocker below). Intended title:
  `test/01: nv::test attributes, discovery, and nieve test --list`.

Delivered:
- Bundled `nv::test`: `#[test]`, `#[each]`, `#[fixture]`, `#![test::companion]` (see deviations),
  `Duration` for `timeout:`.
- Discovery by attribute; stable ids `<file>::<group>::<function>`; `nieve test --list` text+JSON.
- Lint `nv::test::only` for `only: true`.
- Examples under `examples/test/` (including a companion package); CLI coverage in `tests/cli.rs`;
  reference page; usage/man regenerated.

## Checks
| Check | Result |
| --- | --- |
| `cargo test --workspace --locked` | pass (after corpus bless) |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | pass |
| `cargo fmt --all -- --check` | pass |
| `rumdl check` on changed Markdown | pass (`docs/reference/syntax/test.md`, `docs/reference/diagnostics.md`) |

## Deviations and decisions
- Design spelling `#![test::for(module)]` cannot be declared or written: `for` is reserved and the
  reserved-keyword diagnostic rejects even `attribute for`. Shipped as `#![test::companion(module)]`.
  Question in `QUESTIONS.md` under 007.
- Minimal `Duration { millis: Int }` lives in `nv::test` for attribute typing (no time package yet).
- Running tests still errors with a clear message unless `--list` is passed.

## Problems and open questions
- **Blocker:** GitHub PR create (REST and GraphQL, draft and non-draft) returns empty HTTP 500 for
  this repo. Branch is pushed; planner can open the draft when the API recovers, or retry
  `gh stack submit --auto --remote origin` from `nieve-test/`.
- See `QUESTIONS.md` §007 about renaming `companion` → `for` when grammar allows.

## Next
Planner opens the draft PR when GitHub accepts creates. `test/02` waits on strings (`Eq`/`Debug`)
and is out of this task (`next: stop`).
