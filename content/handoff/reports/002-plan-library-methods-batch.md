# Report for 002 Plan the core library methods batch

## Result

Done. Planning only; no Nieve worktree edits. The PR stack plan is in
`../library-methods-plan/` (`00-overview.md` plus language features, method inventory, and
inspiration notes).

## Changes

- Added `library-methods-plan/00-overview.md` — stack `lib/01`–`lib/12`, dependencies, checks.
- Added `library-methods-plan/01-language-features.md` — trait defaults, bound ops, effect
  forward, `Option::Some` as function, field visibility, overflow/`wrapping_*`/`checked_*`,
  `add_assign` / `Bool.toggle`.
- Added `library-methods-plan/02-method-inventory.md` — per-type Keep/Add for String, Option,
  Result, nine collections.
- Added `library-methods-plan/03-inspiration.md` — Kotlin / Laravel / Python mapping and cuts.
- No branches, commits, or PRs (plan lane, `next: stop`).

## Checks

- Read STATE.md, ship plan, `library-methods-scratch/` (README, `core-lib.patch`, probe +
  blocked packages), strings text-types surface on #157 via `nieve-review-001`.
- Spot-check with `nieve-review-001/target/debug/nieve`:
  - `nieve check library-methods-scratch/probe` — clean except deliberate `e02` `add` through
    bound and `e09` `$` typo (matches README).
  - `nieve check library-methods-scratch/blocked` — all listed language gaps still rejected.
  - Scratch probe: `o.map(Option::Some)` fails with payload + effect inference (grounds
    `lib/04`).
- Did not touch `nieve-strings-impl/` or edit any Nieve worktree sources.

## Deviations and decisions

- Inventory baseline is #157, not the older scratch patch against `origin/main`: strings already
  provide a large `String` intrinsic API, so `lib/11` is additive (`join`, `replace`,
  `repeated`, …), not a rewrite of `byte_count` / `find` / `slice`.
- Effect forwarding is its own PR even if the first collection methods use `for` loops;
  adapters need it and STATE called it out.
- Symbolic `+=` is planned as named methods (`add_assign`, `toggle`), consistent with
  operations.md.

## Problems and open questions

Copied to `QUESTIONS.md` under task 002. Non-blocking defaults are in the plan files.

1. **Join spelling:** `sep.join(parts)` vs `parts.joined(with: sep)`?
2. **Checked overflow return:** `Option` (proposed) vs `Result` with a dedicated error?
3. **Field visibility middle tier:** Rust `pub` / private only for `lib/05`, or also
   package-visible fields in the first cut?
4. **Iterator adapters in this stack:** language-only in `lib/03`, or also ship `MapIter` /
   `FilterIter` types in `lib/09`?
5. **`unwrap` / `expect` on Option/Result:** add trapping helpers, or keep `or_throw` only?
6. **HashMap/HashSet `Equatable`/`Hashable`:** ship with Index\* only until iteration order is
   specified for unordered storages?

## Next

Planner reviews the plan, answers open questions, waits for strings on `main` (R1), then
implements from `lib/01` in `nieve-lib/`. This task stops (`next: stop`).
