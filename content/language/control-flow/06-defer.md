# 06. `defer`

Part of the [control flow proposal](00-overview.md). Exits come from
[04 loops and jumps](04-loops-and-jumps.md),
[05 return and give](05-return-give-and-calls-in-place.md), and `throw`.

## Examples

### Run cleanup when the block exits

```nieve
function upload(_ var session: Session, _ chunk: UploadChunk) -> Unit throws InvalidRange {
    session.open();
    defer { session.close(); }
    send(&session, chunk);
}
```

- `defer { }` registers a block that runs when the enclosing block exits: at its end, on
  `return`, `break`, `continue`, `give`, or a thrown error.
- `send` may throw. `session.close()` still runs.

### Last in, first out

```nieve
function steps() -> Unit {
    defer { record("third"); }
    defer { record("second"); }
    record("first");
}
```

- Defers in the same block run in reverse order of registration: `first`, `second`, `third`.
- A defer registered inside a loop body runs at the end of each iteration.

### Seeing how the block exited

```nieve
function transfer(_ var tx: Transaction, _ amount: Int) -> Unit throws Declined | Timeout {
    defer { exit ->
        match exit {
            .Ok(()) -> tx.commit(),
            .Err(Declined(..)) -> tx.rollback(),
            .Err(Timeout()) -> tx.rollback(),
        };
    }
    debit(&tx, amount);
    credit(&tx, amount);
}
```

- `defer { exit -> ... }` receives `exit: Result<Unit, E>`.
- `E` is the exact union of the errors that can be thrown after the `defer` in that block. Here
  `debit` and `credit` throw `Declined | Timeout`, so the `match` is exhaustive over both.
- A normal end, `return`, `break`, `continue`, and `give` all arrive as `.Ok(())`.
- `()` is the `Unit` value, and `.Ok(())` is its pattern.

### Nothing can be thrown past it

```nieve
function tidy(_ var buffer: Buffer) -> Unit {
    defer { exit ->
        match exit {
            .Ok(()) -> buffer.flush(),
        };
    }
    buffer.compact();
}
```

- If nothing after the `defer` throws, `E` is `Never` and the `.Err` arm can be left out.

### A defer body cannot leave

```nieve
function bad(_ items: Vec<Int>) -> Int {
    for item in items {
        defer {
            if less_than(item, 0) {
                break;
            };
        }
    }
    0
}
// error[nv::semantic::jump_out_of_defer]: `break` cannot leave a `defer`
// block; cleanup always runs to its end

function bad_throw(_ var file: File) -> Unit throws CloseError {
    defer { file.close_or_throw(); }
}
// error[nv::semantic::throw_out_of_defer]: a `defer` block cannot throw;
// handle `CloseError` inside it, for example with `try { ... }`
```

## Rules

1. **Grammar.** `defer block` or `defer { exit -> statements }`, a statement that ends at `}` and
   takes no `;`. The parameter header uses the lambda header form
   (`docs/reference/syntax/lambda.md`) with exactly one parameter, of any name.
2. **When it runs.** At every exit from the enclosing block after the `defer` statement was
   reached. A `defer` that was never reached does not run.
3. **Order.** Last in, first out within a block. Inner blocks' defers run before outer ones.
4. **The exit value.** `exit` has type `Result<Unit, E>`, where `E` is the union of the error
   types that can escape the block from points after the `defer`. Errors caught by `try` inside
   the block do not count. If there are none, `E` is `Never`, and `.Err` arms may be omitted.
5. **Jumps arrive as `.Ok(())`.** `return`, `break`, `continue`, and `give` are normal exits for
   the purpose of `exit`. The defer does not see a returned or given value.
6. **The body cannot leave.** `throw`, `return`, `break`, `continue`, and `give` cannot leave a
   defer body (`throw_out_of_defer`, `jump_out_of_defer`). A lambda inside it can still use `give`,
   and `try { ... }` inside it can capture errors.
7. **The original exit continues.** After the defers run, a thrown error keeps propagating and a
   jump continues to its target.
8. **Effects.** A defer body may suspend where the enclosing callable may suspend. Its effects
   are part of the enclosing function's effects.
9. **Keyword.** `defer` is reserved. `()` is the `Unit` literal and pattern.

## Repo notes

- `docs/resources.md` sketches `using(resource) { transaction, exit -> match exit { ... } }` with
  a `ScopeExit` that includes cancellation. `defer` is the language-level form. `exit` covers typed
  errors only, because cancellation and runtime defects are not expected errors
  (`docs/effects.md`). The VM runtime that would deliver cancellation is not in this repo, so this
  batch is frontend-only: syntax, checking, and lowering contracts.
- The grammar has no `()` expression today. This batch adds `()` as the `Unit` literal and
  pattern, which `.Ok(())` needs.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `defer { }` runs when the enclosing block exits, last in, first out | Decided |
| 2 | `defer { exit -> }`: `Result<Unit, E>`, `E` the exact union thrown past it | Decided |
| 3 | `E` is `Never` if nothing can be thrown, so the `.Err` arm is omittable | Decided |
| 4 | `return`, `break`, `continue` arrive as `.Ok(())` | Decided |
| 5 | A defer body cannot throw, return, break, continue, or give out | Decided |
| 6 | A defer does not see the return value | Decided |
| 7 | `give` also arrives as `.Ok(())` | Proposed |
| 8 | `()` is the `Unit` literal and pattern | Proposed |
| 9 | `defer` takes no `;`; the parameter uses the lambda header form | Proposed |
| 10 | Cancellation and defects are outside `exit`; the batch is frontend-only | Proposed |
