# 01. `match` and patterns

Part of the [control flow proposal](00-overview.md). Next:
[02 conditional binding](02-conditional-binding.md),
[03 type tests and unions](03-type-tests-and-unions.md).

Status words: **Current** is in the shipped reference today. **Decided** is confirmed for this
batch. **Proposed** is a pick this document makes inside a decided direction. Everything here ships
in this batch. Supersedes the brace-pattern draft and the call-shaped revision in
`pattern-matching-syntax.md`, which stays as a record.

## Examples

### An exhaustive expression

```nieve
pub enum Event {
    Started,
    Tagged(String),
    Moved { x: Int, y: Int },
}

function title(_ event: Event) -> String {
    match event {
        .Started -> "start",
        .Tagged(label) -> label,
        .Moved(x:, y: 0) -> "along x",
        .Moved(x:, y:) -> "moved",
    }
}
```

- `match` is an expression. Its type is the common type of the arms, as with `if`.
- Each arm is `pattern -> expr,`. A trailing comma is allowed.
- `.Moved(x:, y: 0)` binds `x` and requires `y` to be `0`. `x:` is shorthand for `x: x`.
- The last arm only sees moves with `y` not `0`.

### Patterns are construction with patterns as the arguments

| Shape | Build it | Take it apart |
| :--- | :--- | :--- |
| Unit | `Event::Started`, `.Started` | the same text |
| Positional payload | `.Tagged("beta")` | `.Tagged(label)` |
| Named fields | `Event::Moved(x: 0, y: 1)` | `Event::Moved(x:, y: 0)` |
| Struct | `Point(x: 0, y: 1)` | `Point(x: 0, y:)` |

```nieve
pub struct Point {
    x: Int,
    y: Int,
}

function on_axis(_ point: Point) -> Bool {
    match point {
        Point(x: 0, y:) -> true,
        Point(x:, y: 0) -> true,
        Point(x:, y:) -> false,
    }
}
```

The site guide's `JobState` (`site/content/guides/enums.ts`) reads the same way:

```nieve
enum JobState {
    Queued,
    Failed(String),
    Retrying { attempt: Int, delay: Int },
}

function next_delay(_ state: JobState) -> Int {
    match state {
        .Queued -> 0,
        .Failed(_) -> 0,
        .Retrying(attempt: 1, delay:) -> delay,
        .Retrying(delay:, ..) -> add(delay, delay),
    }
}
```

### Block bodies, and `match` as a statement

```nieve
function describe(_ slot: Slot<Int>) -> String {
    match slot {
        .Empty -> "empty",
        .Filled(value) -> {
            let text = "filled";
            text
        },
    }
}

function note(_ slot: Slot<Int>) -> Unit {
    var seen = 0;
    match slot {
        .Empty -> {},
        .Filled(_) -> { seen = add(seen, 1); },
    };
}
```

- A multi-line arm is a `{ }` block. Its tail is the arm's value.
- A `match` used as a statement ends with `;`, like `if` in
  `examples/packages/upload_client/src/transport/chunk.nv`.

### Guards, `_`, literals, nesting, `as`, and `..`

```nieve
#![scope::import(nv::op, members: [equals])]

pub struct Rect {
    width: Int,
    height: Int,
    color: String,
}

function shape(_ rect: Rect) -> String {
    match rect {
        Rect(width:, height:, ..) if equals(width, height) -> "square",
        Rect(..) -> "rectangle",
    }
}

function classify(_ value: Int) -> String {
    match value {
        0 -> "zero",
        -1 -> "minus one",
        _ -> "other",
    }
}

function inner(_ value: Option<Result<Int, ParseFailed>>) -> Int {
    match value {
        .Some(.Ok(number)) -> number,
        .Some(.Err(_)) -> 0,
        .None -> 0,
    }
}

function width_of(_ rect: Rect) -> Int {
    match rect {
        Rect(width:, ..) as whole -> width,
    }
}
```

- `if` after a pattern is a guard. Pattern bindings are in scope in the guard.
- `_` matches anything and binds nothing. `-1` is one integer literal, as in `grammar.js`.
- `as` binds the whole matched value. It also works inside a pattern: `.Some(.Moved(..) as moved)`.
- `..` skips the remaining fields. Without it, every field must be written.

### Comparing against an existing value

```nieve
#![scope::import(app::limits, as: Limits)]
#![scope::import(nv::op, members: [equals])]

function clamp_move(_ event: Event, ceiling: Int) -> Int {
    match event {
        .Moved(x: Limits::CEILING, ..) -> 0,
        .Moved(x:, ..) if equals(x, ceiling) -> 0,
        .Moved(x:, ..) -> x,
        _ -> 0,
    }
}
```

- `Limits::CEILING` is a qualified path, so it is a value to compare against, never a binding.
- A local value such as the parameter `ceiling` is compared with a guard.
- A bare `ceiling` in the pattern would bind a new name and shadow the parameter, which is a
  warning.

### Fields are named by field, not by `init` label

```nieve
// UploadChunk from examples/packages/upload_client/src/transport/chunk.nv:
// fields `let offset`, `let length`, `var attempts_made`, and two `init`s.

function is_first(_ chunk: UploadChunk) -> Bool {
    match chunk {
        UploadChunk(offset: 0, ..) -> true,
        UploadChunk(..) -> false,
    }
}
```

- Callers build it with `UploadChunk(start: 0, end_exclusive: 8)`. A pattern cannot say `start:`,
  because no field has that name.
- A pattern may name a field only where `chunk.offset` is readable.

### Errors this file adds

```nieve
function missing_case(_ slot: Slot<Int>) -> Int {
    match slot {
        .Filled(value) -> value,
    }
}
// error[nv::semantic::non_exhaustive_match]: `match` is not exhaustive
// missing cases: `.Empty`

function dead_arm(_ slot: Slot<Int>) -> Int {
    match slot {
        .Filled(value) -> value,
        .Empty -> 0,
        .Empty -> 1,
    }
}
// warning[nv::semantic::unreachable_pattern]: this arm is unreachable

function no_dots(_ rect: Rect) -> Int {
    match rect {
        Rect(width:) -> width,
    }
}
// error[nv::semantic::missing_field]: pattern for `Rect` does not mention
// `height` or `color`; write `..` to ignore the remaining fields

function shadowing(_ input: Option<Int>) -> Int {
    match input {
        .Some(input) -> input,
        .None -> 0,
    }
}
// warning[nv::semantic::pattern_shadows]: `input` shadows the parameter
// `input`; rename the binding or compare with a guard

function report_payload(_ outcome: Result<Int, Report<ParseFailed>>) -> Int {
    match outcome {
        .Ok(value) -> value,
        .Err(.Issued(error)) -> 0,
    }
}
// error[nv::semantic::opaque_pattern]: `Report` cannot be destructured;
// bind it with `.Err(report)` and call `report.error()`
```

## Rules

1. **Expression.** `match scrutinee { arms }` is an expression. Arm types join like `if` branches.
   An arm of type `Never`, such as `throw(...)` or `return`, does not constrain the result type.
2. **Scrutinee grammar.** The scrutinee uses the `if` condition rule (`_if_condition` in
   `grammar.js`): no trailing call. `match slot {` would otherwise read as the call `slot { ... }`.
   Bind a `try { ... }` result with `let` first, or write `try(...)`.
3. **Keyword.** `match` is reserved. `as` already is, inside imports (`as: Alias`).
4. **Names.** `.Name` when the expected type is known, `Type::Name` otherwise, `Type(...)` for a
   struct. A unit variant has no parentheses. A name followed by `(` is a constructor pattern.
5. **Positional payload.** One unlabeled sub-pattern: `.Filled(n)`, `.Filled(7)`, `.Filled(_)`.
6. **Named fields.** `label: pattern`, with the declared field names in declaration order, the same
   order as call arguments (`docs/reference/syntax/call.md`). An unlabeled sub-pattern on a
   named-field variant is `nv::semantic::argument_label`, as in construction.
7. **Shorthand.** `label:` alone means `label: label`. It exists only in patterns; calls still write
   `x: x`.
8. **Rest.** `..` is last and skips every unwritten field. `.Tagged(..)` means `.Tagged(_)`. `..` on
   a unit variant is an error. Leaving a field out without `..` is `missing_field`.
9. **Visibility.** A field may be named in a pattern only where `value.field` is readable. `Report`
   is opaque: no pattern can look inside it (`nv::semantic::opaque_pattern`).
10. **Bindings.** A bare name always binds. `_` never binds. A binding that shadows a name already
    in scope is the warning `pattern_shadows`. Pattern bindings are immutable, like `let`; see
    [09 mutation](09-mutation.md) for assigning through `var`.
11. **Values in patterns.** Literal patterns are integers, strings, and booleans. Floats and typed
    numeric literals such as `#:UInt16(8080)` are not patterns. A qualified path such as
    `Limits::CEILING` is a value, never a binding, and compares with the `equals` operation for
    its type. Anything else uses a guard.
12. **Guards.** `pattern if condition -> expr`. A guarded arm never counts toward exhaustiveness.
13. **Exhaustiveness.** A missing case is the error `non_exhaustive_match`, listing the missing
    patterns. An arm that earlier arms already cover is the warning `unreachable_pattern`. `Bool`
    is exhaustive with `true` and `false`. Unions of structs are covered in
    [03](03-type-tests-and-unions.md).
14. **Pipelines and lambdas.** `match` is an expression, so `values |> get(at: 0) |> match $$ { }`
    and `{ match $0 { ... } }` work. There is no `|> match { }` form without `$$`.

## Repo notes

- The design notes still say pattern matching is out of scope (`docs/errors.md` §2,
  `docs/callables.md` non-goals), and their sketches write arms with `=>` (`docs/errors.md`,
  `docs/embedding.md`, `docs/resources.md`). The docs PR rewrites them
  ([00](00-overview.md#pr-stack)).
- Nieve has no `==`. Equality is the `equals` operation from `nv::op`, so guards write
  `if equals(x, ceiling)`.
- `Report<E>` is declared as `pub enum Report<E> { Issued(E) }` in
  `crates/nieve_core_lib/nv/src/outcome.nv`. The opaque rule is a checker rule; the declaration can
  stay.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `match` is an exhaustive expression; arms `pattern -> expr,`; `{ }` blocks | Decided |
| 2 | Guards with `if`; `_` wildcard; bare names bind; nested patterns; `as` | Decided |
| 3 | Literal patterns: integers, strings, booleans; no float or typed numeric literals | Decided |
| 4 | Scrutinee follows the `if` condition grammar; bind `try { }` first | Decided |
| 5 | `match` statement ends in `;`; `match` is reserved | Decided |
| 6 | Missing cases are an error listing them; unreachable arms warn | Decided |
| 7 | Patterns mirror construction calls | Decided |
| 8 | `x:` shorthand in patterns only, not calls | Decided |
| 9 | Field names, not `init` labels; only where `value.field` is readable | Decided |
| 10 | Labeled sub-patterns in declaration order; `..` required to skip | Decided |
| 11 | `Report` is opaque to patterns | Decided |
| 12 | Existing values: guard or qualified path pattern; paths never bind | Decided |
| 13 | Warning when a pattern binding shadows a name in scope | Decided |
| 14 | Diagnostic names `pattern_shadows`, `opaque_pattern` | Proposed |
| 15 | Path patterns compare with the type's `equals` operation | Proposed |
