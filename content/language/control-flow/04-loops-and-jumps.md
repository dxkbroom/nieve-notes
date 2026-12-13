# 04. Loops and jumps: `for`, `while`, `break`, `continue`, labels

Part of the [control flow proposal](00-overview.md). `for` uses the traits in
[07 iteration](07-iteration-and-effects-in-traits.md). `return`, `give`, and jumps out of lambdas
are in [05](05-return-give-and-calls-in-place.md).

## Examples

### `for` and `while`

```nieve
function total(_ delays: Vec<Int>) -> Int {
    var sum = 0;
    for delay in delays {
        sum = add(sum, delay);
    }
    sum
}

function count_down(_ start: Int) -> Int {
    var remaining = start;
    var steps = 0;
    while less_than(0, remaining) {
        remaining = subtract(remaining, 1);
        steps = add(steps, 1);
    }
    steps
}
```

- `for pattern in expr { }` runs the body once per item.
- `while condition { }` runs while the `Bool` condition is `true`. The condition uses the `if`
  condition grammar.
- Both are statements of type `Unit`. They end at `}` and take no `;`.
- There is no `repeat-while` and no `loop`. Write `while true { }` for an endless loop.

### Patterns in `for`

```nieve
#![scope::import(nv::op, members: [equals])]

function report(_ counts: IndexMap<String, Int>) -> Int {
    var errors = 0;
    for Entry(key:, value:) in counts {
        if equals(key, "error") {
            errors = add(errors, value);
        };
    }
    errors
}
```

- The pattern must be irrefutable. A map yields `Entry<K, V>`
  ([08 collections](08-collections.md)), and `Entry(key:, value:)` covers every entry.
- A refutable pattern is `nv::semantic::refutable_pattern`. Use `while let` or a `match` in the
  body to skip items.

### What `for` means

```nieve
// for delay in delays { body }
// is checked and lowered as:
{
    var it = delays.iterator();
    while let .Some(delay) = it.next() {
        body
    }
}
```

- `iterator()` comes from `Iterable<T>`, and `next(var self)` from `Iterator<T>`
  ([07](07-iteration-and-effects-in-traits.md)).
- An `Iterator<T>` value can be used directly: `for line in reader { }` skips the
  `iterator()` call.
- `it` is hidden. The body cannot name it.

### `break` and `continue`

```nieve
function first_slow(_ delays: Vec<Int>) -> Option<Int> {
    var found: Option<Int> = .None;
    for delay in delays {
        if less_than(delay, 1000) {
            continue;
        };
        found = .Some(delay);
        break;
    }
    found
}
```

- `break` leaves the nearest loop. `continue` starts its next iteration.
- Both are expressions of type `Never`, like `throw(...)`, so they work as `match` arms:
  `.None -> continue,`.
- Loops have type `Unit`, so `break` carries no value.

### Labeled loops

```nieve
#![scope::import(nv::op, members: [equals])]

function find_cell(_ rows: Vec<Vec<Int>>, _ target: Int) -> Bool {
    var found = false;
    outer: for row in rows {
        for cell in row {
            if equals(cell, target) {
                found = true;
                break outer;
            };
            if less_than(cell, 0) {
                continue outer;
            };
        }
    }
    found
}
```

- **Proposed spelling:** `name:` before `for` or `while`, and `break name;` / `continue name;`.
  This reads like Nieve's argument labels and like Swift.
- A label names a loop only. It is not an expression or a binding, and it may shadow nothing.

### Errors

```nieve
function stray() -> Unit {
    break;
}
// error[nv::semantic::break_outside_loop]: `break` is not inside a loop

function wrong_label(_ rows: Vec<Vec<Int>>) -> Unit {
    outer: for row in rows {
        break inner;
    }
}
// error[nv::semantic::unknown_loop_label]: no enclosing loop is labeled
// `inner`

function shadowed_label(_ rows: Vec<Vec<Int>>) -> Unit {
    outer: for row in rows {
        outer: for cell in row {
            continue outer;
        }
    }
}
// error[nv::semantic::duplicate_loop_label]: `outer` already labels an
// enclosing loop
```

## Rules

1. **Grammar.** `for pattern in expr block`, `while condition block`, and `while let`
   ([02](02-conditional-binding.md)), each optionally preceded by `label:`. All are statements, not
   expressions: they cannot be a block's tail value, and they take no `;`.
2. **`for` desugaring.** `for p in e { body }` is
   `{ var it = e.iterator(); while let .Some(p) = it.next() { body } }`, or without `.iterator()`
   when `e` is already an `Iterator<T>`. The checker reports errors against the `for` form, not
   the lowering.
3. **Effects of iteration.** A `for` has the effects of `iterator()` and of `next`, which is the
   iterator's associated effect `Next`. A `for` over a suspending iterator is legal only where the
   enclosing callable may suspend ([07](07-iteration-and-effects-in-traits.md)).
4. **Irrefutable `for` patterns.** The item pattern must cover the item type.
5. **Jumps.** `break`, `break label`, `continue`, and `continue label` are expressions of type
   `Never`. They target the nearest loop, or the labeled one, in the same function or in a lambda
   called in place ([05](05-return-give-and-calls-in-place.md)).
6. **Defers run.** A jump out of a block runs that block's `defer`s first, with `exit = .Ok(())`
   ([06](06-defer.md)).
7. **Keywords.** `for`, `in`, `while`, `break`, and `continue` are reserved. A label uses ordinary
   identifier rules, and a statement that starts `name:` before `for` or `while` is a label.

## Repo notes

- `docs/embedding.md` sketches `loop { ... break ... }`. There is no `loop` here; the docs PR
  rewrites it as `while true`.
- `docs/contracts.md` §5 uses `for` and `return` inside an `and` with `variadic lazy` parameters.
  The loops land here; variadic and lazy parameters are not part of this batch.
- `docs/operations.md` §6 leaves the iterator/next contract for `for` open and sketches
  `trait Iterable { type Item; operation nv::op::iterate(self) ... }`. This batch closes it with
  `Iterable<T>.iterator()` and `Iterator<T>.next(var self)` as traits, not operations. Only those
  core identities lower `for`.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `for pattern in expr { }`, pattern irrefutable | Decided |
| 2 | `for` desugars to `var it = expr.iterator(); while let .Some(p) = it.next() { }` | Decided |
| 3 | `while cond { }`; loops are `Unit` statements; no `repeat-while` | Decided |
| 4 | `break`, `continue`, labeled forms for nested loops | Decided |
| 5 | Label spelling `outer: for ...`, `break outer;` | Proposed |
| 6 | Loops take no `;` after `}` | Proposed |
| 7 | Jumps are `Never`-typed expressions | Proposed |
| 8 | No `loop`; `while true` instead | Proposed |
| 9 | `for` accepts an `Iterator<T>` directly | Proposed |
