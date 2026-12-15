# Core library methods batch

PR stack plan for `lib/01…` after the strings stack lands on `main` (rebase point R1). Owner:
planner lane, worktree `nieve-lib/`.

Status (Dec 13, 2026): the owner moved to the worker's `lib` lane on Dec 10. Strings and `lib/01` to
`lib/07` (task 013, #180 to #186) are merged; `lib/08` to `lib/12` (task 014) are in progress.
The plan folder is now `language/library-methods/` in `notes/`. Methods for `String`, `Option`, `Result` and the nine
bundled collections, written in Nieve where bodies are possible; language features that unblock
those methods land first.

Companion files:

- [01 language features](01-language-features.md) — gaps, landing PR, acceptance.
- [02 method inventory](02-method-inventory.md) — per-type current surface and proposed additions.
- [03 inspiration](03-inspiration.md) — Kotlin / Laravel / Python mapping and cuts.

Baseline for the inventory: PR #157 (`str/04-interpolation`) on top of the strings text-types
work. Spot-checks used the `nieve` binary from `nieve-review-001` at that head against
`library-methods-scratch/`. Do not use `nieve-strings-impl/` while it is busy.

## Goal

Ship a usable core method surface so user code and later stacks (lint rules, tests, async corpus)
stop inventing local helpers for `Option` / `Result` combinators, collection transforms, and
common string work. Arithmetic traps by default (Q7) with explicit `wrapping_*` / `checked_*`.

## What is already on the strings head

After strings, `String` already has an intrinsic method set (`byte_count`, `char_count`,
`grapheme_count`, `is_empty`, `chars` / `graphemes` / `bytes`, `contains`, `starts_with`,
`ends_with`, `find` → `StringIndex`, `slice`, `split`, `lines`, `trim`, `upper`, `lower`,
`normalize`). `Char`, `Grapheme`, `Bytes`, `StringBuilder`, `Display` / `Debug` land with that
stack. The library batch **extends** strings; it does not re-litigate that surface.

`Option` today: `is_some`, `is_none`, `unwrap_or`, `or_throw`, `map`.
`Result` today: `unwrap_or`, `or_throw`, `map`, `map_err` (plus `or_throw` on `Result<T, Report<E>>`).
Collections today: trait methods (`size`, `contains`, `get`) plus `Vec.push` and `concat` /
`from_elements` / `from_entries` hooks. No `is_empty`, `map`, `filter`, `fold`, set algebra, or
map `keys` / `values`.

## Language features (must precede or gate the Nieve bodies)

| Feature | Why | PR |
| :--- | :--- | :--- |
| Trait default method bodies | Put `is_empty`, `map`, `filter`, … on `Collection` / `Iterator` once | `lib/01` |
| Operations through trait / op bounds | `when T: Ordered` / `when T: add` must resolve `less_than` / `add` | `lib/02` |
| Associated effect forwarding | `effect Next = I::Next` for iterator adapters | `lib/03` |
| Enum variant as function value | `o.map(Option::Some)` and lambda returns of `.Some` | `lib/04` |
| Rust-style field visibility | Private fields for `StringIndex`, `Entry` helpers, opaque wrappers | `lib/05` |
| Integer overflow traps + `wrapping_*` / `checked_*` | Q7; also widen numeric ops beyond `Int64` | `lib/06` |
| `add_assign` and `Bool.toggle` as methods | Named compound assignment / flip (no symbolic `+=`) | `lib/07` |

`pub` on every new inherent method is a standing rule for `lib/08…`, not its own PR. Symbolic
operators and index syntax stay rejected (design). Statement-`if` semicolon quirks are out of
scope.

## Proposed stack

| Branch | Scope | Depends on | Checks / acceptance |
| :--- | :--- | :--- | :--- |
| `lib/01-trait-defaults` | Grammar + checker: trait methods may carry default bodies; impls may omit them | R1 | `nieve check` on trait-with-default examples; workspace test / clippy / fmt; analysis bench if hot path |
| `lib/02-bound-ops` | Operation and trait-method lookup through `when T: Ordered` / `when T: add` / `Equatable` | R1 (parallel with 01 after rebase) | `max_of` / `sum_of` from scratch `blocked/` and `e02` become clean; no regression on concrete `Int` calls |
| `lib/03-effect-forward` | `effect Assoc = T::Assoc` in impls; adapters may forward `I::Next` | 01 helpful | `Wrap` / `MapIter`-style cases from scratch check; `effect_exceeds_bound` still fires when wrong |
| `lib/04-variant-as-fn` | Enum constructors as function values; fix `Option::Some` / `.Some` under expected `function(T) -> Option<T>` | R1 | `o.map(Option::Some)` type-checks; effect param inferred; examples + diagnostic corpus |
| `lib/05-field-visibility` | `pub` on struct fields; default private outside the declaring module/package (Rust-style) | R1 | Private field access diagnoses; `StringIndex` / similar can hide representation; docs |
| `lib/06-overflow-and-widths` | Default arithmetic traps (defect); `wrapping_add` / `checked_add` / … ops or methods; ops for `Float`, `UInt`, `Byte` and sized widths as needed | R1 | Overflow tests on interpreter; checked returns `Option`; wrapping never traps; VM note points at `vm/04` for chunk lowering |
| `lib/07-assign-toggle` | Inherent `add_assign` (and kin) on numeric types; `Bool.toggle(var self)`; optional `concat_assign` on `String` / `StringBuilder` if useful | 06 for numeric assign | Writable-place calls only; docs in mutation / operations |
| `lib/08-option-result` | Nieve bodies for Option / Result combinators; `Equatable` / `Hashable` when payload allows | 04 for `Option::Some` style; 02 for bound equals | Bundled `nv` checks; user package like scratch `use/` for Option/Result; examples under `examples/semantics/` |
| `lib/09-list-methods` | Collection / List defaults and inherent methods on `Vec`, `Deque`, `LinkedList` | 01, 02; 03 if adapters ship here | `is_empty`, `first` / `last`, `map` / `filter` / `fold`, `any` / `all`, `reversed`, `take` / `drop`, `contains` via equals; effect-polymorphic `map` |
| `lib/10-set-map-methods` | Set algebra and Map projections on the six hash/index/tree storages | 01, 02, 09 patterns | `keys` / `values`, `insert` / `remove` / `clear` as needed, `union` / `intersect` / `difference`, entry helpers |
| `lib/11-string-methods` | Nieve (and minimal new hooks) on `String`: `join`, `replace`, `repeated`, `find_last`, strip/pad helpers, parse helpers as decided in inventory | Strings on main; 08 for Option returns | Scratch `e10` shapes check against real API; lint stand-ins (`characters` / `lowercase` / byte length) can move to library |
| `lib/12-docs-and-corpus` | Reference pages, guides, focused `examples/syntax` / `examples/semantics`, site fences | 08–11 | `rumdl`; `nieve docs`; materializing-syntax rule from `AGENTS.md` |

Stack as one `gh stack` of drafts. Planner marks ready and merges bottom-up.

## Dependency sketch

```mermaid
flowchart TD
  R1(["R1: strings on main"])
  R1 --> G1
  subgraph G1["lib/01 to lib/05: analysis and language, can overlap in review"]
    direction TB
    L1["lib/01 trait defaults"] ~~~ L2["lib/02 bound ops"] ~~~ L3["lib/03 effect forward"] ~~~ L4["lib/04 variant-as-fn"] ~~~ L5["lib/05 field visibility"]
  end
  R1 --> L6["lib/06 overflow / widths"] --> L7["lib/07 assign/toggle"]
  G1 --> L8["lib/08 option/result"] --> L9["lib/09 lists"] --> L10["lib/10 sets/maps"]
  R1 --> L11["lib/11 strings<br/><small>strings String API</small>"]
  L10 --> L12["lib/12 docs (last)"]
```

`lib/01`–`lib/05` are mostly analysis / language and can overlap in review once each is green.
Method PRs stay ordered so Collection defaults exist before per-storage fills.

## Standing rules for method PRs

- Prefer Nieve bodies over new intrinsics. Add a hook only when the body needs bytes, hashing
  mix, allocation primitives, or overflow flags the interpreter already owns.
- New inherent methods are `pub`.
- Effect-polymorphic callbacks use `effect E` and `effects E` (as `Option.map` already does).
- No symbolic operators. Compound updates are methods / operations (`add_assign`), not `+=`.
- Keep per-item query shape; no package-wide index.
- Docs and one-bit examples move with the code that introduces the bit.

## Out of scope for this stack

- Matcher library, optional requirements, `Context<R>`, hot flows (ship plan).
- Lazy iterator adapter types (`MapIter` / `FilterIter`); `lib/03` is language-only and `lib/09`
  ships eager collection transforms (Q4).
- Symbolic `+` / `==` / `[]` (permanently out).
- Shell, host ops, async (other lanes).
- Saturating arithmetic (not in Q7); add later if wanted.

## Decisions (from QUESTIONS.md, task 002)

1. **Join spelling.** `parts.joined(with: sep)` — one spelling on the iterable; no `sep.join(parts)`.
2. **Checked overflow return.** `Option` (`checked_add` and friends return `Option<Int>`).
3. **Field visibility.** `pub` and private only in `lib/05` (private = declaring file). No
   package-visible tier in this stack.
4. **Iterator adapters.** Language feature only in `lib/03`. `lib/09` ships eager `map` / `filter` /
   `fold` returning `Vec` (or the same storage). Lazy `MapIter` / `FilterIter` wait for a later
   batch.
5. **`unwrap` / `expect`.** Keep `or_throw` only; no trapping helpers.
6. **Unordered collection equality and hash.** `Equatable` for all nine collections now (same size
   and every entry present). `Hashable` only for ordered storages (`Vec`, `Deque`, `LinkedList`,
   `IndexSet`, `IndexMap`, `TreeSet`, `TreeMap`) until a commutative hash mix exists.
