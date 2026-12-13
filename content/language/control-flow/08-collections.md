# 08. Collections: behavior traits and storage types

Part of the [control flow proposal](00-overview.md). Builds on the iteration traits in
[07](07-iteration-and-effects-in-traits.md). `for` over collections is in
[04](04-loops-and-jumps.md).

## Examples

### Literals pick a default storage

```nieve
function samples() -> Unit {
    let delays = [100, 250, 250];
    let counts = ["timeout": 2, "retry": 1];
    let unique = Set [100, 250, 250];
    let empty_counts: IndexMap<String, Int> = [:];
}
```

- `[100, 250, 250]` builds a `Vec<Int>`.
- `["timeout": 2, "retry": 1]` builds an `IndexMap<String, Int>`, which keeps insertion order.
- `Set [...]` builds an `IndexSet<Int>`: duplicates are dropped and the first-seen order is kept.

### Annotations and prefixes select other storage

```nieve
function chosen() -> Unit {
    let queue: Deque<Int> = [1, 2, 3];
    let sorted = TreeSet [3, 1, 2];
    let lookup: HashMap<String, Int> = ["cold": 2, "warm": 1];
    let chain = LinkedList [1, 2];
}
```

- These are the existing collection initializer rules (`docs/reference/syntax/collection.md`):
  a binding annotation, parameter, return type, or prefix chooses the type.

### Write functions against behavior

```nieve
function total(_ values: Collection<Int>) -> Int {
    var sum = 0;
    for value in values {
        sum = add(sum, value);
    }
    sum
}

function first_or_zero(_ values: List<Int>) -> Int {
    values.get(at: 0).unwrap_or(0)
}

function knows(_ seen: Set<String>, _ name: String) -> Bool {
    seen.contains(name)
}

function retry_count(_ counts: Map<String, Int>) -> Int {
    counts.get("retry").unwrap_or(0)
}

function run() -> Int {
    let delays = [100, 250];
    let ordered = Deque [5, 6];
    add(total(delays), first_or_zero(ordered))
}
```

- `List`, `Set`, `Map`, and `Collection` are traits. A `Vec` and a `Deque` both pass as
  `List<Int>`.
- As types, traits dispatch dynamically. As bounds they dispatch statically:

```nieve
function total_static<C>(_ values: C) -> Int when C: Collection<Int> {
    var sum = 0;
    for value in values {
        sum = add(sum, value);
    }
    sum
}
```

### Maps are collections of entries

```nieve
function busiest(_ counts: Map<String, Int>) -> String {
    var best = "";
    var most = 0;
    for Entry(key:, value:) in counts {
        if less_than(most, value) {
            best = key;
            most = value;
        };
    }
    best
}
```

### The trait declarations

```nieve
// nv::collections

pub trait Collection<T>: Iterable<T> {
    function size(self) -> Int;
    function contains(self, _ value: T) -> Bool when T: equals;
}

pub trait List<T>: Collection<T> {
    function get(self, at index: Int) -> Option<T>;
}

pub trait Set<T>: Collection<T> {}

pub trait Map<K, V>: Collection<Entry<K, V>> {
    function get(self, _ key: K) -> Option<V>;
}
```

- `Collection` is finite, unlike `Iterable`. `List` adds a stable order and `get(at:)`. `Set`
  promises unique membership. `Map` is a collection of `Entry<K, V>` with `get(key)`.
- `when T: equals` names the `equals` operation as a bound.

## Storage types

| Storage | Implements | Notes |
| :--- | :--- | :--- |
| `Vec<T>` | `List<T>` | Contiguous; default for `[a, b]` |
| `Deque<T>` | `List<T>` | Fast at both ends |
| `LinkedList<T>` | `List<T>` | Node-based |
| `HashMap<K, V>` | `Map<K, V>` | Unordered; needs `hash` and `equals` on `K` |
| `IndexMap<K, V>` | `Map<K, V>` | Insertion order; default for `[k: v]` |
| `TreeMap<K, V>` | `Map<K, V>` | Sorted by `less_than` on `K` |
| `HashSet<T>` | `Set<T>` | Unordered; needs `hash` and `equals` |
| `IndexSet<T>` | `Set<T>` | Insertion order; default for `Set [a, b]` |
| `TreeSet<T>` | `Set<T>` | Sorted by `less_than` |

There is no fixed-size `Array`.

## Rules

1. **Behavior versus storage.** `Iterable`, `Collection`, `List`, `Set`, and `Map` are traits
   ([07](07-iteration-and-effects-in-traits.md)). The nine types above are concrete storage with
   value semantics and copy-on-write ([09](09-mutation.md)).
2. **Literal defaults.** With no target type, `[a, b]` is `Vec`, `[k: v]` and `[:]` are
   `IndexMap`, and `Set [a, b]` is `IndexSet`. A trait name as a prefix or annotation picks that
   trait's default storage: `List` gives `Vec`, `Map` gives `IndexMap`, `Set` gives `IndexSet`.
   With a trait annotation, the binding has the trait type.
3. **Other storage.** An annotation, parameter, return type, or prefix with a storage name builds
   that type, as today.
4. **Construction traits.** `FromElements` and `FromEntries` stay the way brackets build a type.
   Every storage type implements one of them, and custom collections keep working.
5. **Operations.** `get` and `concat` keep their `nv::op` impls on the storage types, so
   `values |> get(at: 0)` still works. `hash` joins `nv::op` for `HashMap` and `HashSet`.
6. **Highlighting.** `List`, `Set`, `Map`, `Collection`, `Iterable`, and `Iterator` highlight as
   traits (LSP `interface`); `Vec` and the other storage names highlight as types.

## Migration from today's primitives

Today `nv::collections` declares `List<T>`, `Set<T>`, `Map<K, V>`, `IndexMap<K, V>`, and
`Entry<K, V>` as concrete primitives, and an element initializer builds `List<T>` while an entry
initializer builds `Map<K, V>`.

| Today | After this batch |
| :--- | :--- |
| `List<T>` storage | `Vec<T>`; `List<T>` is the trait |
| `Map<K, V>` storage | `HashMap<K, V>`; `Map<K, V>` is the trait |
| `[k: v]` builds `Map` | `[k: v]` builds `IndexMap`, so iteration keeps insertion order |
| `Set<T>` storage | `HashSet<T>`; `Set<T>` is the trait |
| `Set [a, b]` builds `Set` | `Set [a, b]` builds `IndexSet` |
| `IndexMap<K, V>` | Unchanged, and implements `Map<K, V>` |
| `Entry<K, V>` | Unchanged; now the item type of every `Map` |
| `impl nv::op::get for List<T>` | `impl nv::op::get for Vec<T>` (and `Deque`, `LinkedList`) |

- Existing annotations such as `values: List<Int>` keep compiling as trait types. The language
  server offers **Use `Vec<Int>`** where a concrete type was meant.
- The prelude exports the six traits and the nine storage types, plus `Entry`.
- `#![scope::literal_defaults(...)]` in `prelude.nv` gains `elements: Vec` and `entries: IndexMap`.
  Each trait names its default storage with `#[collection::default_storage(Vec)]`.
- `docs/reference/syntax/collection.md`, `generics.md` (the built-in applied types list),
  `operations.md` (`get` on `List`), `pipeline.md`, the collections guide, and the examples that
  name `List`, `Set`, or `Map` are updated in the same PR.

## Repo notes

- Today's prelude exports `List, Set, Map, IndexMap, Entry` as types
  (`crates/nieve_core_lib/nv/src/prelude.nv`). After the rename, `List`, `Set`, and `Map` are
  still exported, as traits, so imports keep resolving.
- `docs/reference/syntax/collection.md` limits `FromElements` and `FromEntries` to one conformance
  per struct, in the file that declares it. That limit stays.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `Collection<T>`: finite `Iterable` with `size` and `contains` | Decided |
| 2 | `List`: order and `get(at:)`; `Set`: unique; `Map`: entries and `get(key)` | Decided |
| 3 | Nine storage types: Vec, Deque, LinkedList, Hash/Index/TreeMap, Hash/Index/TreeSet | Decided |
| 4 | No fixed-size `Array` | Decided |
| 5 | `[..]` builds `Vec`, `[k: v]` builds `IndexMap`, `Set [..]` builds `IndexSet` | Decided |
| 6 | Traits as types and bounds; trait highlight as LSP `interface` | Decided |
| 7 | Today's `List`/`Map`/`Set` become traits, with a migration | Decided |
| 8 | A trait prefix or annotation picks the trait's default storage | Proposed |
| 9 | Operation names as bounds: `when T: equals` | Proposed |
| 10 | `hash` operation in `nv::op`; `#[collection::default_storage(...)]` | Proposed |
| 11 | Old annotations compile as trait types, with a fix-it | Proposed |
