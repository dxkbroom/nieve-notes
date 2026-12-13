# Method inventory

Baseline: bundled `nv` on PR #157 (`str/04` head). "Keep" means already shipping or shipping with
strings. "Add" is this batch. Signatures are Nieve-shaped; exact labels can tighten in
implementation.

Inspiration cuts and renames: [03 inspiration](03-inspiration.md).

## Option\<T\>

**Keep**

| Method | Notes |
| :--- | :--- |
| `is_some` / `is_none` | intrinsic |
| `unwrap_or` | intrinsic |
| `or_throw` | intrinsic |
| `map` | intrinsic, `effect F`, `.AtMostOnce` |

**Add** (`lib/08`, Nieve bodies unless noted)

| Method | Signature sketch | Source |
| :--- | :--- | :--- |
| `map_or` | `(self, default: U, _ transform: function(T) -> U) -> U` | Rust / probe |
| `map_or_else` | `(self, _ default: function() -> U, _ transform: function(T) -> U) -> U` | Rust |
| `and_then` | `(self, _ transform: function(T) -> Option<U>) -> Option<U>` (+ effect) | Rust / Kotlin `flatMap` |
| `filter` | `(self, _ keep: function(T) -> Bool) -> Option<T>` | Rust / Kotlin |
| `or_else` | `(self, _ other: function() -> Option<T>) -> Option<T>` | Rust |
| `unwrap_or_else` | `(self, _ default: function() -> T) -> T` | Rust |
| `ok_or` | `(self, _ error: E) -> Result<T, E>` | Rust |
| `ok_or_else` | `(self, _ error: function() -> E) -> Result<T, E>` | Rust |
| `flatten` | `(self: Option<Option<T>>) -> Option<T>` | Rust |
| `xor` | `(self, _ other: Option<T>) -> Option<T>` | Rust; optional |
| ~~`expect` / `unwrap`~~ | — | **cut (Q5):** keep `or_throw` only |

**Traits:** `Equatable` / `Hashable` / `Debug` (Debug already on strings head) when `T` conforms.

## Result\<T, E\>

**Keep**

| Method | Notes |
| :--- | :--- |
| `unwrap_or` | intrinsic |
| `or_throw` | intrinsic (+ Report overload) |
| `map` / `map_err` | intrinsic, effect-polymorphic |

**Add** (`lib/08`)

| Method | Signature sketch | Source |
| :--- | :--- | :--- |
| `is_ok` / `is_err` | `-> Bool` | Rust / Kotlin |
| `ok` | `-> Option<T>` | Rust |
| `err` | `-> Option<E>` | Rust |
| `map_or` / `map_or_else` | like Option | Rust |
| `and_then` | `(self, _ transform: function(T) -> Result<U, E>) -> Result<U, E>` | Rust / Kotlin `flatMap` |
| `or_else` | `(self, _ transform: function(E) -> Result<T, F>) -> Result<T, F>` | Rust |
| `unwrap_or_else` | `(self, _ default: function(E) -> T) -> T` | Rust |
| `flatten` | `Result<Result<T, E>, E> -> Result<T, E>` | Rust |
| `inspect` / `inspect_err` | side-effecting views | Rust; optional, needs effect param |

**Traits:** `Equatable` / `Hashable` when both sides conform; `Debug` already present.

## String

**Keep** (strings stack — do not duplicate as Nieve rewrites unless demoting an intrinsic)

Counts and views: `byte_count`, `char_count`, `grapheme_count`, `is_empty`, `chars`,
`graphemes`, `bytes`.
Search / slice: `contains`, `starts_with`, `ends_with`, `find` → `StringIndex`, `start_index`,
`end_index`, `slice`.
Split / trim / case: `split`, `lines`, `trim`, `upper`, `lower`, `normalize`.
Ops: `equals`, `concat`, `less_than`, `Hashable` / `Ordered`, `Display` / `Debug`.

**Add** (`lib/11`)

| Method | Signature sketch | Intrinsic? | Source |
| :--- | :--- | :--- | :--- |
| `repeated` | `(self, times n: Int) -> String` | no (loop + concat) | Kotlin `repeat`, Python `*` |
| `replace` | `(self, _ from: String, with to: String) -> String` | maybe if multi-pass cost | Kotlin / Python / Laravel |
| `joined` | `(self: Iterable/parts, with sep: String) -> String` — **Q1:** `parts.joined(with: sep)` only; no `sep.join(parts)` | no | Kotlin `joinToString`, Python `join`, Laravel `implode` |
| `find_last` | `-> Option<StringIndex>` | yes or Nieve over bytes | Kotlin / Python `rfind` |
| `strip_prefix` / `strip_suffix` | `-> Option<String>` | no | Rust |
| `trim_start` / `trim_end` | `-> String` | likely intrinsic sibling of `trim` | Rust / Python |
| `pad_start` / `pad_end` | `(self, to width: Int, with fill: Char = ' ') -> String` | can wrap existing `pad` helper | Kotlin / Laravel / Python |
| `split_once` | `-> Option<(String, String)>` or struct pair | no | Rust / Laravel `before`/`after` |
| `is_blank` | whitespace-only | no over `trim` | Kotlin `isBlank` |
| `to_int` / `parse` family | `-> Option<Int>` (and other widths) | digit loop or intrinsic | Python / Laravel; shell design uses `Int.parse` |

**Defer / cut**

- Locale-aware case, regex, format templates beyond interpolation (already shipping).
- Mutating string APIs (`String` stays immutable; builders stay on `StringBuilder`).
- Full Unicode property API beyond what `Char` already exposes.

Lint design stand-ins (`characters`, `lowercase`, byte length) map to `chars` / `char_count`,
`lower`, `byte_count` once this PR lands.

## Nine collections

Shared behavior traits already: `Collection` (`size`, `contains`), `List` (`get`), `Set`,
`Map` (`get`), plus `Iterable` / `Iterator`.

### Defaults on traits (`lib/01` + `lib/09`)

| Method | On | Body idea |
| :--- | :--- | :--- |
| `is_empty` | `Collection` | `equals(size(), 0)` |
| `map` | `List` or extension via Iterable | build `Vec` through `for` + push; `effect E` |
| `filter` | same | keep matching elements |
| `fold` / `reduce` | same | accumulator |
| `any` / `all` / `none` | `Collection` | short-circuiting loops |
| `count_where` | `Collection` | optional |
| `for_each` | `Collection` | optional; effect-polymorphic |

Prefer implementing transforms that return storage on concrete types or as defaults that build
`Vec` / `IndexSet` / `IndexMap`, and document the return storage. Kotlin returns new lists;
Nieve should pick `Vec` for list maps unless annotated. **Q4:** `lib/09` ships eager `map` /
`filter` / `fold` returning `Vec` (or the same storage); lazy `MapIter` / `FilterIter` wait for a
later batch (`lib/03` is language-only).

### Vec / Deque / LinkedList (`lib/09`)

| Method | Vec | Deque | LinkedList | Notes |
| :--- | :---: | :---: | :---: | :--- |
| `push` | keep | add | add | Deque also `push_front` / `push_back` |
| `pop` | add | add (`pop_front` / `pop_back`) | add | `Option<T>` |
| `clear` | add | add | add | `var self` |
| `first` / `last` | add | add | add | `Option<T>` via `get` |
| `map` / `filter` / `fold` | add | add | add | effect-aware `map` |
| `reversed` | add | add | add | |
| `take` / `drop` | add | add | add | |
| `append` / `extend` | add | add | add | from `Iterable` |
| `insert` / `remove_at` | add | add | add | index-based |
| `retain` | add | add | add | filter in place |
| `sort` | add | — | — | needs `Ordered` (`lib/02`) |
| `binary_search` | add | — | — | optional |

### HashSet / IndexSet / TreeSet (`lib/10`)

| Method | Notes |
| :--- | :--- |
| `insert` / `remove` / `clear` | `var self`; `insert` may return `Bool` |
| `is_empty` | default |
| `union` / `intersect` / `difference` / `symmetric_difference` | return same storage or `IndexSet`; document |
| `is_subset` / `is_disjoint` | |
| `filter` / `map` (to `Vec` or set) | map needs hash/order bounds to rebuild a set |

### HashMap / IndexMap / TreeMap (`lib/10`)

| Method | Notes |
| :--- | :--- |
| `insert` / `remove` / `clear` | `var self`; `insert` → `Option<V>` previous |
| `contains_key` | via `get` |
| `keys` / `values` | `Vec<K>` / `Vec<V>` (probe `keys`) |
| `is_empty` | default |
| `get_or_insert` | `var self` |
| `entry`-style API | defer unless field visibility + small Entry enum is cheap |
| `merge` / `extend` | from entries |

### Equatable for collections (`lib/09` / `lib/10`)

**Q6:** `Equatable` for all nine collections when elements conform (equality is the same size and
every entry present; order-independent for Hash*). Prefer after `lib/02` so element `equals`
works through bounds. `Hashable` only for ordered storages (`Vec`, `Deque`, `LinkedList`,
`IndexSet`, `IndexMap`, `TreeSet`, `TreeMap`) until a commutative hash mix exists for Hash*.

## Bool and integers (support surface)

| Item | PR |
| :--- | :--- |
| `Bool.toggle` | `lib/07` |
| `not` already exists as free/op — keep | — |
| `add_assign` / kin on integer widths | `lib/07` |
| `wrapping_*` / `checked_*` | `lib/06` |
| Ops on `Float`, `UInt`, `Byte`, sized ints | `lib/06` |

## Report / Cause / Exit

No method expansion in this batch beyond what errors design already ships. `Cause::Denied`
lands with host grants, not here.

## Minimal new intrinsics (checklist for implementers)

Only add hooks when Nieve cannot express the body:

- Collection mutators beyond `push` if storage is opaque: `pop`, `clear`, `insert`, `remove`,
  set/map insert-remove.
- String: `find_last`, `trim_start` / `trim_end` if not writable over existing hooks;
  `replace` if a single-pass intrinsic is required for performance.
- Integer overflow flags for checked/wrapping.
- Avoid re-adding `string.byte_at` / `slice_bytes` from the old scratch patch: #157 already has
  `StringIndex` + `slice` + views.
