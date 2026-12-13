# 05. `return`, `give`, and `#[contract::calls_in_place]`

Part of the [control flow proposal](00-overview.md). Loops and `break` / `continue` are in
[04](04-loops-and-jumps.md). Cleanup on these exits is in [06 defer](06-defer.md).

## Examples

### `return` exits the function

```nieve
#![scope::import(nv::op, members: [equals, multiply])]

function retry_delay(_ attempt: Int) -> Int {
    if less_than(attempt, 1) {
        return 0;
    };
    multiply(attempt, 250)
}

function log_only(_ message: String) -> Unit {
    if equals(message, "") {
        return;
    };
    record(message);
}
```

- `return value` exits the nearest `function` declaration, or `init`, with that value.
- `return` with no value is `return ()`, for a `Unit` function.
- `return` is an expression of type `Never`, so `.None -> return 0,` works as a `match` arm.
- A function's value is otherwise still its last expression.

### `give` exits the nearest lambda

```nieve
function clamp_all(_ slot: Option<Int>) -> Option<Int> {
    slot.map({ value ->
        if less_than(value, 0) {
            give 0;
        };
        if less_than(1000, value) {
            give 1000;
        };
        value
    })
}
```

- `give value` ends the nearest enclosing lambda with that value. It works in every lambda.
- `give` outside any lambda is an error. In a function body, use `return`.
- There are no labels on `give` or `return`.

### Jumping out of a lambda called in place

```nieve
#![scope::import(nv::op, members: [equals])]

function first_valid(_ inputs: Vec<String>) -> Int {
    for input in inputs {
        let parsed = try {
            if equals(input, "") {
                continue;
            };
            parse_int(input)
        };
        if let .Ok(value) = parsed {
            return value;
        };
    }
    0
}
```

- `try` declares `#[contract::calls_in_place(action, count: .ExactlyOnce)]`. Its lambda runs
  before `try` returns and never escapes, so `continue` and `return` inside it act on the
  enclosing loop and function.
- A `continue` taken inside `try { }` produces no `Result`; control goes straight to the next
  iteration.

### Declaring a function that calls in place

```nieve
#[contract::calls_in_place(action, count: .AtMostOnce)]
function when_ready(_ ready: Bool, _ action: function() -> Unit) -> Unit {
    if ready {
        action();
    };
}

function run(_ ready: Bool) -> Int {
    when_ready(ready) {
        return 1;
    };
    0
}
```

- The contract is checked against the body. Calling `action` twice under `.AtMostOnce` is
  `nv::contract::invocation_count`.
- The trailing lambda's `return 1` leaves `run`.

### Escaping lambdas cannot jump

```nieve
type Handler = function() -> Unit;

function store(_ action: Handler) -> Handler {
    action
}

function bad(_ items: Vec<Int>) -> Unit {
    for item in items {
        store({ break; });
    }
}
// error[nv::semantic::jump_out_of_lambda]: `break` cannot leave this lambda,
// because `store` does not declare `#[contract::calls_in_place(action, ...)]`
// help: use `give` to end the lambda, or return a value and branch outside
```

## Rules

1. **`return`.** `return expr` and `return` are `Never`-typed expressions. They exit the nearest
   `function` or `init`, after running pending `defer`s ([06](06-defer.md)). The value must fit
   the declared return type, and `return` alone needs `Unit`.
2. **`give`.** `give expr` and `give` are `Never`-typed expressions that exit the nearest lambda,
   whether or not it is called in place. The given value joins the lambda's tail value to form its
   result type. `give` outside a lambda is `nv::semantic::give_outside_lambda`.
3. **Jumps from lambdas.** `return`, `break`, and `continue` inside a lambda are allowed only when
   the lambda is passed directly to a parameter that has `#[contract::calls_in_place(...)]`, and
   that is true for each lambda between the jump and its target. They then act on the enclosing
   function or loop. Otherwise the error is `jump_out_of_lambda`.
4. **`calls_in_place`.** `#[contract::calls_in_place(parameter, count: .Count)]` is compiler-known;
   no user attribute declarations are needed. `count:` is one of `.ExactlyOnce`, `.AtMostOnce`,
   `.AtLeastOnce`, `.Unknown` (`docs/contracts.md` §4). The promise is that the callback runs
   synchronously during the call and is never stored or started in the background.
5. **Verification.** The checker verifies the contract over the callee's body. A missing call
   path under `.ExactlyOnce`, or a second call under `.AtMostOnce`, is
   `nv::contract::invocation_count`. Storing or returning the callback is
   `nv::contract::escaping_callback`.
6. **Bundled contracts.** `try` and `try_report` declare `.ExactlyOnce`. `Option.map`,
   `Result.map`, and `Result.map_err` declare `.AtMostOnce`.
7. **Function types.** A contract may be written on a function type, as in `docs/contracts.md` §8.
   Assigning a callable to such a type requires at least the same guarantee.
8. **Captures.** A lambda that is called in place may capture `var` parameters and locals and
   assign them. An escaping lambda may not capture `var` parameters ([09](09-mutation.md)).
9. **Keywords.** `return` and `give` are reserved.

## Repo notes

- The task's examples name `with` as a calls-in-place function. There is no `with` in the bundled
  `nv` package or the docs today. `try` and `try_report` (`control.nv`) are the shipped ones.
- `docs/contracts.md` §4 shows `let result: Int;` with definite initialization through the
  callback. `let` still requires an initializer, so that use of `count:` is not part of this
  batch. The count is verified and shown in hover.
- `docs/effects.md` describes `try` with `deferred T` and `effect E`. The attribute goes on the
  intrinsic declaration in `control.nv`, whatever that parameter's spelling becomes.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `return` exits the nearest `function` declaration | Decided |
| 2 | Jumps in a lambda only through a `calls_in_place` parameter; otherwise error | Decided |
| 3 | `calls_in_place` lands as a compiler-known attribute | Decided |
| 4 | `give value` exits the nearest lambda, in any lambda; no labels on return | Decided |
| 5 | A lambda's value is otherwise its last expression | Decided |
| 6 | `return` / `give` with no value mean `Unit` | Proposed |
| 7 | `return` also exits an `init` | Proposed |
| 8 | Every lambda on the path to the target must be called in place | Proposed |
| 9 | `Option.map`, `Result.map`, `map_err` declare `.AtMostOnce` | Proposed |
| 10 | Names `give_outside_lambda`, `jump_out_of_lambda`, `escaping_callback` | Proposed |
