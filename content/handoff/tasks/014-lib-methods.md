status: merged
lane: lib
next: stop

# 014 Library lane: the methods (`lib/08` to `lib/12`)

Blocked until task 013 is merged.

## Goal
Method surfaces for `Option`, `Result`, the nine collections and `String`, written in Nieve, plus docs.

## Context
- Plan: `../language/library-methods/02-method-inventory.md`, `03-inspiration.md`, and the stack table in
  `00-overview.md`. Decisions (`QUESTIONS.md`): `parts.joined(with: sep)`; `checked_*` returns `Option`;
  eager `map`/`filter` on collections, no lazy adapter types yet; no `unwrap`/`expect`; `Equatable` for
  all nine collections, `Hashable` only for the ordered ones.
- Standing rules: every new inherent method is `pub`; prefer Nieve bodies over new intrinsics; no
  symbolic operators; per-item query shape.

## Scope (stacked)
`lib/08-option-result`, `lib/09-list-methods`, `lib/10-set-map-methods`, `lib/11-string-methods`,
`lib/12-docs-and-corpus`.

## Checks
- The merge gate (`cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test --workspace`); `mise run nvim:test` and the site highlighter build when the grammar or
  queries change; `rumdl check` on changed Markdown; `mise run render` if usage or man output changes;
  the 8,000-function benchmark when a PR touches the checker or resolver (within 3 percent).

## Done when
- Five drafts stacked, gate green, `reports/014-lib-methods.md` listing methods added per type.

## Review notes

Dec 13, 1:00 AM (planner): task 013 is merged (#180 to #186). Status flipped from blocked to ready. Start from `origin/main` (`a5a4711`). The planner rebased and force-pushed the old `lib/0x` branches, so don't reuse the local branches in `nieve-lib/`: fetch, then branch `lib/08-*` from `origin/main`.

Dec 13, 4:14 AM (planner): merged #198 to #202 as `06ecfe9`. Dropped #193's duplicate
`Equatable for Vec` in favor of the library's version. Set algebra (needs `when` on inherent impls
or `Self`-returning trait methods) is the next lib task.
