# 07. Iteration, traits, and effects in traits

Part of the [control flow proposal](00-overview.md). `for` is in [04](04-loops-and-jumps.md). The
collection traits and storage types built on these are in [08](08-collections.md). `var self` is in
[09](09-mutation.md).

## Examples

### The two iteration traits

```nieve
// nv::iter, exported by the prelude.

pub trait Iterator<T> {
    effect Next;

    function next(var self) -> Option<T> effects Next;
}

pub trait Iterable<T> {
    type Iter: Iterator<T>;

    function iterator(self) -> Iter;
}
```

- `Iterator<T>` produces items one at a time. `next` takes `var self`, because advancing changes the
  iterator.
- `effect Next;` is an associated effect. Each implementation chooses it.
- `Iterable<T>` hands out a fresh iterator. Neither trait promises that iteration ends.

### Choosing the associated effect

```nieve
pub struct Countdown {
    var remaining: Int,
}

impl Iterator<Int> for Countdown {
    effect Next = ;

    function next(var self) -> Option<Int> {
        if less_than(self.remaining, 1) {
            return .None;
        };
        self.remaining = subtract(self.remaining, 1);
        .Some(self.remaining)
    }
}
```

- `effect Next = ;` is the empty effect: this `next` neither throws nor suspends.
- The impl may leave the `effects Next` clause off. It may do less than the trait allows, never
  more.

### A stream is a suspending iterator

```nieve
// Host package `net`, file `lines.nv`. The host implements bodyless functions.

pub struct LineReader {}

pub struct IoError {
    message: String,
}

pub impl Iterator<String> for LineReader {
    effect Next = suspend throws IoError;

    function next(var self) -> Option<String> effects Next;
}

pub function open_lines(_ address: String) -> LineReader;
```

```nieve
#![scope::import(net::lines, members: [open_lines])]
#![scope::import(net::lines, types: [IoError])]

function count_lines(_ address: String) -> Int throws IoError {
    var count = 0;
    for line in open_lines(address) {
        count = add(count, 1);
    }
    count
}
```

- There is no separate async iterator. A stream is an `Iterator` whose `Next` includes `suspend`.
  A channel receiver is the same kind of `Iterator`.
- `count_lines` may suspend and throws `IoError`, both inferred from `Next`. As in
  `docs/effects.md`, suspension needs no `await` at the call.
- A `for` over this iterator is legal only where suspension is legal (rule 7).

### Generic code carries the effect along

```nieve
function sum<I>(_ items: I) -> Int effects I::Next when I: Iterator<Int> {
    var it = items;
    var total = 0;
    while let .Some(value) = it.next() {
        total = add(total, value);
    }
    total
}

function sum_now<I>(_ items: I) -> Int when I: Iterator<Int>, I::Next: NonSuspending {
    sum(items)
}
```

- `effects I::Next` says `sum` does whatever `next` does, and nothing more.
- `when I::Next: NonSuspending` accepts only iterators that cannot suspend. A `LineReader` argument
  is an error at the call to `sum_now`.

### Traits as types

```nieve
function first_two(_ var items: Iterator<Int>) -> Int {
    let first = items.next().unwrap_or(0);
    let second = items.next().unwrap_or(0);
    add(first, second)
}
```

- A trait name used as a type is a value of some type that implements it, with dynamic dispatch.
- As a type, `Iterator<Int>` has `Next` equal to the empty effect. To accept a stream, write the
  effect as a labeled type argument: `Iterator<String, Next: suspend throws IoError>`.

### Effect bounds are ceilings

```nieve
pub trait Source<T> {
    function read(self) -> T throws Unavailable;
}

impl Source<Int> for Constant {
    function read(self) -> Int {
        self.value
    }
}

impl Source<Int> for Flaky {
    function read(self) -> Int throws Unavailable | Timeout {
        throw(Timeout())
    }
}
// error[nv::semantic::effect_exceeds_bound]: `Flaky.read` may throw
// `Timeout`, but `Source.read` allows only `Unavailable`
```

- `Constant.read` throws nothing. Doing less than the trait allows is fine.
- A trait cannot require an impl to throw or suspend; callers only learn the ceiling.

## Rules

1. **Trait declarations.** `pub trait Name<T> { items }`. Items are method signatures with no body,
   associated types `type Name: Bound;`, and associated effects `effect Name;`. Implementations
   use `impl Name<T> for Type { ... }`, like the existing `impl FromElements for Readings`
   (`docs/reference/syntax/collection.md`), and supply `type Name = Type;` and
   `effect Name = effects;`.
2. **Effect sets.** An effect set is a list of `suspend` and `throws A | B`, in that order. The
   empty set is written as nothing: `effect Next = ;`. A function declares a ceiling with
   `effects ...` after its return type. The existing `throws E` clause remains and limits only
   errors; `effects` limits errors and suspension together.
3. **Upper bounds.** An effect written on a trait method, directly or through an associated effect,
   is a ceiling. An impl may do less, never more (`effect_exceeds_bound`). An omitted clause on a
   trait method means the empty set. `requires` is not changed by this batch.
4. **`Iterator<T>`.** `function next(var self) -> Option<T> effects Next;` with the associated
   `effect Next;`. Returning `.None` once does not promise that later calls return `.None`.
5. **`Iterable<T>`.** `function iterator(self) -> Iter;` with `type Iter: Iterator<T>;`. Every
   `Iterator<T>` is also accepted by `for` directly ([04](04-loops-and-jumps.md)).
6. **Projections and bounds.** `I::Next` names an associated effect, `I::Iter` an associated type.
   `when` lists bounds after the signature: `when I: Iterator<Int>, I::Next: NonSuspending`.
   `NonSuspending` and `Infallible` are compiler-known effect bounds.
7. **Where suspension is legal.** In any function without an `effects` clause, since suspension
   is inferred, or whose `effects` clause includes `suspend`. A `throws` clause alone does not
   forbid it. It is not legal in `const` initializers, parameter
   defaults, or under a `NonSuspending` bound (`suspend_not_allowed`).
8. **Traits as types.** A trait used as a type is a dynamically dispatched value. Its associated
   effects default to the empty set unless given as labeled type arguments (`Next: ...`).
   Associated types follow the same rule, as in `Iterable<Int, Iter: Countdown>`.
9. **Traits as bounds.** `<I>` with `when I: Iterator<Int>` dispatches statically.
10. **Highlighting.** Trait names use a distinct token type: LSP semantic token `interface`, and a
    tree-sitter capture `@type.interface` in `editors/nvim/queries` and the site highlighter
    (`site/src/lib/nieve-highlight.ts`).
11. **Keywords.** `trait`, `effect`, `effects`, `suspend`, and `when` are reserved.

## Repo notes

- `docs/effects.md` gives the notation as a "candidate", with suspension and effects inferred and
  `suspend function` only in comments. This batch makes `effects`, `suspend`, and associated
  effects real syntax. It does not add `effect E` generic parameters or the `satisfy` /
  `without_errors` transformations.
- `docs/reference/syntax/collection.md` says general trait declarations and user-defined trait
  bounds are design work. This batch adds both. `FromElements` and `FromEntries` become ordinary
  traits in `nv::collections` with the same associated types.
- `docs/operations.md` §6 sketches `Iterable` with `type Item` and an `iterate` operation. This
  batch uses a generic `Iterable<T>` with an `iterator()` method instead, and notes that
  operations and traits stay distinct.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Traits describe behavior; concrete types describe storage | Decided |
| 2 | `Iterator<T>.next(var self) -> Option<T> effects Next` with `effect Next;` | Decided |
| 3 | `Iterable<T>.iterator()`; neither promises termination | Decided |
| 4 | No separate async iterator; streams and channel receivers are Iterators | Decided |
| 5 | `for` over a suspending iterator only where suspension is legal | Decided |
| 6 | Generic code propagates `effects I::Next`; `when I::Next: NonSuspending` | Decided |
| 7 | Trait method effects are upper bounds; a trait cannot require them | Decided |
| 8 | `requires` untouched | Decided |
| 9 | Traits usable as types (dynamic) and bounds; highlighted as LSP `interface` | Decided |
| 10 | `trait` declaration syntax; `effect Next = ;` for the empty set | Proposed |
| 11 | `Iterable` carries `type Iter: Iterator<T>` | Proposed |
| 12 | Trait types fix associated effects with labeled type arguments, default empty | Proposed |
| 13 | `throws E` limits only errors; `effects` limits errors and suspension | Proposed |
| 14 | Traits live in `nv::iter` and the prelude | Proposed |
