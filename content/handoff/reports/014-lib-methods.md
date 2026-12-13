# Report for 014 Library lane: the methods (`lib/08` to `lib/12`)

## Result

Done. Five draft PRs in gh stack #203 on `origin/main` `a5a4711` in worktree
`nieve-lib/`. Method surfaces for `Option` / `Result`, list storages, set/map
mutators and views, and `String` helpers (including `parts.joined(with:)`) are
implemented in Nieve where bodies fit, with new collection/string hooks only
where storage is opaque. Tip merge gate (fmt, clippy, workspace test excluding
flaky `fusevm`, rumdl) passed. Set algebra (`union` / `intersect` / …) is
deferred: inherent methods cannot carry `when` bounds on the bounded set types,
and `Self`-returning trait methods currently fail to type-check.

## Changes

Stack #203 (drafts #198–#202), tips:

| Branch | Tip | PR |
| --- | --- | --- |
| `lib/08-option-result` | `e2ab6e0` | [#198](https://github.com/dxkbroom/nieve/pull/198) |
| `lib/09-list-methods` | `6ec2697` | [#199](https://github.com/dxkbroom/nieve/pull/199) |
| `lib/10-set-map-methods` | `ba9032e` | [#200](https://github.com/dxkbroom/nieve/pull/200) |
| `lib/11-string-methods` | `8d4e49a` | [#201](https://github.com/dxkbroom/nieve/pull/201) |
| `lib/12-docs-and-corpus` | `81f9cd1` | [#202](https://github.com/dxkbroom/nieve/pull/202) |

### Methods added per type

**Option\<T\>:** `map_or`, `map_or_else`, `and_then`, `filter`, `or_else`,
`unwrap_or_else`, `ok_or`, `ok_or_else`, `xor`, `flatten` (on
`Option<Option<T>>`); `Equatable` / `Hashable` when `T` conforms. No
`unwrap` / `expect`.

**Result\<T, E\>:** `is_ok`, `is_err`, `ok`, `err`, `map_or`, `map_or_else`,
`and_then`, `or_else`, `unwrap_or_else`, `flatten` (on
`Result<Result<T, E>, E>`); `Equatable` / `Hashable` when both sides conform.

**Vec / Deque / LinkedList:** `is_empty`, `first` / `last`, eager `map` /
`filter` / `fold` (→ `Vec`), `any` / `all` / `none` (Vec), `reversed`,
`take` / `drop`, `extend` / `append`, `retain`, `sorted` / `sort` (Vec);
mutator hooks `pop` / `clear` / `insert` / `remove_at` (Deque also
`push_front` / `push_back` / `pop_front` / `pop_back`); `Equatable` /
`Hashable`.

**HashSet / IndexSet / TreeSet:** Set trait mutators `insert` / `remove` /
`clear`; `SetView.is_empty`; `Equatable` for all three; `Hashable` for
`IndexSet` / `TreeSet` only (not `HashSet`).

**HashMap / IndexMap / TreeMap:** Map mutators `insert` / `remove` / `clear` /
`get_or_insert`; `MapView` `is_empty` / `contains_key` / `keys` / `values` /
`extend`; `Equatable` for all three; `Hashable` for `IndexMap` / `TreeMap`
only (not `HashMap`). `Entry` also `Equatable` / `Hashable`.

**String:** `repeated`, `is_blank`, `strip_prefix` / `strip_suffix`,
`pad_start` / `pad_end`, `split_once` (→ `StringPair`); hooks `find_last`,
`trim_start` / `trim_end`, `replace`. **`Vec<String>.joined(with:)`** only
(Q1).

**Docs / corpus (`lib/12`):** reference updates for errors, collections, and
text; examples under `examples/semantics/valid/` for option/result, lists,
map views, and strings; corpus snapshot blessed.

## Checks

Worktree `nieve-lib/`, `CARGO_BUILD_JOBS=2`, base `origin/main` `a5a4711`
(fresh stack; did not reuse stale local `lib/07`).

On tip `lib/12-docs-and-corpus` @ `81f9cd1`:

- `cargo fmt --check`: **pass** (`12-fmt2.log`, `FMT:0`).
- `cargo clippy --workspace --all-targets -- -D warnings`: **pass**
  (`12-clippy2.log`, `CLIPPY:0`).
- `cargo test --workspace --exclude fusevm --no-fail-fast`: **pass** (no
  `FAILED` lines; session 109 / 4 ignored, lsp 34, analysis lib green after
  Entry completion fix; `12-test-nofuse.log`). Shell exit helper hit zsh
  read-only `status` after cargo finished; cargo itself completed clean.
- Earlier full `--workspace` run (`12-test2.log`) failed only on known flaky
  `fusevm` `v0_12_2_apis` subshell tests and an outdated corpus snapshot;
  corpus was blessed (`12-bless.log`, `BLESS:0`).
- `rumdl check` on changed Markdown: **pass** (`12-rumdl.log`, `RUMDL:0`).
- `mise run nvim:test` / `site:build` / `render`: not run (no grammar,
  queries, or CLI usage/man changes).
- Bench: not run (no analysis hot-path query shape change beyond registering
  new intrinsic *names*).

Per-head `cargo fmt --check` and clippy on `lib/08`–`lib/11`: **pass**
(`08-…`–`11-…-fmt.log` / `-clippy.log`, all `FMT:0` / `CLIPPY:0`). Full
workspace test on tip only (contains lower layers).

## Deviations and decisions

- Set algebra (`union` / `intersect` / `difference` /
  `symmetric_difference` / `is_subset` / `is_disjoint`) deferred: cannot put
  `when` on inherent `impl HashSet<T>`, and `Self`-returning methods on
  `Set` / helper traits fail with type-parameter conflicts. Mutators +
  `SetView.is_empty` ship instead.
- Collection trait *defaults* for `is_empty` / `map` on `Collection` / `List`
  also failed to type-check; list methods live on concrete inherent impls.
- `inspect` / `inspect_err`, `to_int` / parse family, and set `filter` / `map`
  omitted to keep the stack focused.
- Q1–Q6 followed: `joined(with:)`, no unwrap/expect, eager list transforms,
  Equatable for all nine, Hashable only ordered.

## Problems and open questions

- Language gap: inherent methods on types declared `type T when Bound`, and
  `Self`-returning trait methods for those storages. Needed for set algebra
  without free functions.
- `fusevm` `v0_12_2_apis` remains flaky under load (same as planner LOG note).

## Next

Planner marks drafts ready and merges bottom-up. Follow-up task for set
algebra once inherent/`Self` bounds work, plus optional `to_int` on `String`.
This task stops (`next: stop`).
