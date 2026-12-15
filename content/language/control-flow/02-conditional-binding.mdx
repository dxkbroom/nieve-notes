# 02. Conditional binding: `else if`, `if let`, `let else`, `while let`, irrefutable `let`

Part of the [control flow proposal](00-overview.md). Builds on
[01 match and patterns](01-match-and-patterns.md). `while` and `for` are in
[04 loops and jumps](04-loops-and-jumps.md).

## Examples

### `else if`

```nieve
function band(_ delay_ms: Int) -> String {
    if less_than(delay_ms, 100) {
        "fast"
    } else if less_than(delay_ms, 1000) {
        "normal"
    } else {
        "slow"
    }
}
```

- `else if` is sugar for `else { if ... }`. The whole chain is one expression.
- There is no `fallthrough`, in `if` chains or in `match`.

### `if let`

```nieve
function shown(_ nickname: Option<String>) -> String {
    if let .Some(name) = nickname {
        name
    } else {
        "Anonymous"
    }
}

function port_label(_ port: Option<Int>, _ fallback: Option<Int>) -> String {
    if let .Some(80) = port {
        "http"
    } else if let .Some(other) = fallback {
        "fallback"
    } else {
        "none"
    }
}

function count_tagged(_ event: Event) -> Unit {
    var tagged = 0;
    if let .Tagged(_) = event {
        tagged = add(tagged, 1);
    };
}
```

- `if let pattern = expr { } else { }` runs the first block when the pattern matches, with its
  bindings in scope there.
- `else if let` chains like `else if`.
- Without `else`, the `if let` has type `Unit`, and as a statement it ends with `;`.

### `let else`

```nieve
struct MissingName {}

function require_name(_ nickname: Option<String>) -> String throws MissingName {
    let .Some(name) = nickname else {
        throw(MissingName())
    };
    name
}

function first_port(_ ports: Vec<Int>) -> Int {
    let .Some(port) = ports.get(at: 0) else {
        return 443;
    };
    port
}
```

- The bindings stay in scope after the statement.
- The `else` block must have type `Never`: `throw(...)`, `return`, `break`, or `continue`
  ([04](04-loops-and-jumps.md), [05](05-return-give-and-calls-in-place.md)).

```nieve
function bad_let(_ nickname: Option<String>) -> String {
    let .Some(name) = nickname else {
        "Anonymous"
    };
    name
}
// error[nv::semantic::let_else_must_diverge]: the `else` block of a `let`
// pattern must have type `Never`, but this block has type `String`
```

### Irrefutable `let`

```nieve
#![scope::import(nv::op, members: [multiply])]

function area(_ rect: Rect) -> Int {
    let Rect(width:, height:, ..) = rect;
    multiply(width, height)
}

function offsets(_ chunk: UploadChunk) -> Int {
    let UploadChunk(offset: start, length:, ..) = chunk;
    add(start, length)
}
```

- A pattern that cannot fail needs no `else`.
- A refutable pattern without `else` is an error:

```nieve
function first(_ slot: Slot<Int>) -> Int {
    let .Filled(value) = slot;
    value
}
// error[nv::semantic::refutable_pattern]: `.Filled(value)` does not cover
// `.Empty`; add `else { ... }` or use `match`
```

### `while let`

```nieve
function drain(_ readings: Vec<Int>) -> Int {
    var total = 0;
    var it = readings.iterator();
    while let .Some(reading) = it.next() {
        total = add(total, reading);
    }
    total
}
```

- `while let` repeats while the pattern matches. It is a loop statement of type `Unit`; see
  [04](04-loops-and-jumps.md) for `break`, `continue`, and loop labels.
- `it` is `var` because `next` takes `var self` ([09 mutation](09-mutation.md)).
- This is exactly what `for reading in readings { }` desugars to
  ([07](07-iteration-and-effects-in-traits.md)).

## Rules

1. `else` may be followed by a block or by another `if` or `if let`.
2. `if let`, `let ... else`, and `while let` take any pattern from [01](01-match-and-patterns.md).
   The right-hand side follows the `if` condition grammar: no trailing call.
3. `if let` without `else` has type `Unit`; the then-block must then also be `Unit`.
4. `let pattern = expr else { block };` requires the block to have type `Never`
   (`let_else_must_diverge`).
5. `let pattern = expr;` with no `else` requires an irrefutable pattern (`refutable_pattern`). A
   bare name is the existing `let` and keeps its annotation form, `let name: Type = expr;`. A
   destructuring `let` takes no type annotation; annotate the right-hand side instead.
6. Bindings from `let` patterns are immutable. `var` with a pattern is not part of this batch; use
   `let` and then `var copy = name;`.
7. `while let` is a statement of type `Unit`, ends at `}`, and takes no `;`
   ([04](04-loops-and-jumps.md)).

## Repo notes

- `let` today is `let name (: Type)? = expr;` only (`grammar.js` `let_statement`). Patterns extend
  it; the plain form keeps its shape.
- `if` already takes an optional `else` block. `else if` adds `if_expression` as a second choice
  after `else`.
- `Vec` and `ports.get(at: 0)` come from [08 collections](08-collections.md). Today the same code
  is written with `List<Int>` and `values |> get(at: 0)`.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `if/else` stays an expression; `else if` sugar; no `fallthrough` | Decided |
| 2 | `if let pat = expr { } else { }` | Decided |
| 3 | `let pat = expr else { }`, `else` must be `Never` | Decided |
| 4 | Irrefutable `let Point(x:, y:) = p;` without `else` | Decided |
| 5 | `while let` | Decided |
| 6 | `else if let` chains | Proposed |
| 7 | No type annotation on a destructuring `let`; no `var` patterns | Proposed |
| 8 | Diagnostic `refutable_pattern` | Proposed |
