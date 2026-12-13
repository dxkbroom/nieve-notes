# Inspiration: Kotlin, Laravel, Python

Nieve stays callable-first (no symbolic operators). Names below are mapped to Nieve verbs and
method shapes from [02 method inventory](02-method-inventory.md).

## Kotlin

| Kotlin | Nieve direction |
| :--- | :--- |
| `let` / `also` / `run` / `apply` / `with` | Skip as language; use pipelines and lambdas |
| `?.` / `?:` | `Option` methods + `unwrap_or` / `or_else`; no `?.` syntax |
| `map` / `flatMap` / `filter` / `fold` on collections | Same names; `and_then` for Option/Result flatMap |
| `first` / `last` / `take` / `drop` / `any` / `all` / `none` | Same |
| `joinToString` | `separator.join(parts)` or `parts.joined(with:)` — pick one in `lib/11` |
| `repeat` on Char/String | `repeated(times:)` |
| `isNullOrEmpty` / `isBlank` | `is_empty` / `is_blank` |
| `Result` / `runCatching` | existing `Result` + `try`; no `runCatching` sugar |
| `sequence` / lazy iterators | defer full sequence API; `Iterator` adapters only as needed |
| `+=` on collections | `push` / `extend` / `add_assign` where typed |

## Laravel / PHP collections and strings

| Laravel / PHP | Nieve direction |
| :--- | :--- |
| `collect()->map/filter/reduce/pluck` | Collection methods; no separate `Collection` value type beyond traits |
| `pluck` / `only` / `except` | Map helpers optional in `lib/10`; not first cut |
| `when` / `unless` / higher-order messages | Skip (too magic) |
| `Str::contains/startsWith/endsWith` | Already on `String` |
| `Str::before/after/between` | `split_once` / slice + `find` |
| `Str::repeat/padLeft/padRight` | `repeated` / `pad_start` / `pad_end` |
| `Str::replace/replaceFirst` | `replace`; first-only optional |
| `implode` / `explode` | `join` / `split` |
| `blank` / `filled` | `is_blank` / `is_some`-style helpers on Option separately |

## Python

| Python | Nieve direction |
| :--- | :--- |
| `str.join` | `join` with separator as receiver preferred |
| `str.split/rsplit/partition` | `split` exists; `split_once` ≈ `partition` |
| `str.strip/lstrip/rstrip` | `trim` / `trim_start` / `trim_end` |
| `str.find/rfind/replace/startswith/endswith` | mostly present; add `find_last`, `replace` |
| `list.append/pop/extend` | `push` / `pop` / `extend` |
| `dict.keys/values/items` | `keys` / `values`; items are `Entry` iteration |
| `set` algebra `| & - ^` | named `union` / `intersect` / `difference` / `symmetric_difference` |
| `int` overflow | Python unbounded ints — **not** followed; Q7 traps |
| `Optional` typing | `Option` methods |

## Naming conventions for this batch

- Snake_case methods (`is_empty`, `and_then`, `starts_with`) matching today's `nv` style.
- Labeled parameters where they disambiguate (`at:`, `from:`, `to:`, `by:`, `with:`, `times:`).
- Prefer one obvious name over aliases (`and_then` not also `flat_map`, unless a short alias is
  justified in docs).
- No English sentence APIs (`when`, `unless`, `tap`).
