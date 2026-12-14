# Pattern matching in Nieve

A design showcase for people writing Nieve: `match` as an exhaustive
expression, patterns, guards, `if let` / `let else` / `while let`, and
how matching works with `try`, `Report`, lambdas, and pipelines. This is
not an implementation, and it does not change the language yet.

Written against `main` at `588bfe5`. Since the first draft of this
document, enums, inherent methods, function types, lambdas,
`Never` / `throw`, `Option` / `Result` / `try` / `Report`, pipelines,
and partial application have all landed in the shipped reference. Paths
below are relative to the repo. Sources: the reference pages in
`docs/reference/syntax/`; the site guides on the stacked `guides/*`
branches (`site/content/guides/*.ts`, tip `ad6fe65`); the bundled `nv`
package (`crates/nieve_core_lib/nv/src/`); `examples/`; and
`crates/tree-sitter-nieve/grammar.js`. The earlier showcase is
`errors-stack-syntax.md`.

**Current** means the parser and checker already accept the construct,
and the snippet cites where. **Decided** is committed for this
proposal. **Proposed** is new syntax or a preferred default that is
still listed as an open decision when a real choice remains. `match`
itself is not implemented; every snippet that uses it is **Proposed**
or **Decided**, never **Current**.

Existing syntax this document builds on, and must follow:

- Functions are introduced with `function`, with labels and `_`
  positional parameters (`docs/reference/syntax/function.md`,
  `parameter.md`, `call.md`). Function types use the full word
  `function(...)`, with labels in the type and defaults left out
  (`function.md#function-types`).
- Enums separate variants with commas, trailing comma allowed. A
  variant is a unit, a single positional payload, or named fields
  declared in braces: `Moved { x: Int, y: Int }`. **Construction does
  not use braces.** It uses a call: `Event::Moved(x: 0, y: 1)`, or
  `.Moved(x: 0, y: 1)` when the expected type is known
  (`docs/reference/syntax/enum.md`: "Named fields use labeled
  arguments, not braces at the value site").
- Structs are built the same way, with labeled arguments:
  `RetryPolicy(max_attempts: 5)`. Memberwise labels are the field
  names; declaring an `init` replaces them with the init's labels. The
  only brace form at a value site is `Self { ... }` inside an `init`
  (`docs/reference/syntax/struct.md`, `grammar.js` `field_construction`).
- Methods are `value.method()` or `Type::method(value)`, declared in
  separate `impl` blocks with a bare `self`. There is no UFCS
  (`docs/reference/syntax/methods.md`).
- Named operations such as `equals` and `add`, not symbolic operators
  (`docs/reference/syntax/operations.md`). The prelude exports `add`,
  `subtract`, `divide`, and `less_than`; `equals` is imported from
  `nv::op` (`crates/nieve_core_lib/nv/src/prelude.nv`).
- Pipelines use `|>` and the topic `$$`; lambdas use `$0` and
  `{ a, b -> ... }`; a single trailing lambda is the last argument
  (`pipeline.md`, `lambda.md`).
- `throw(...)` is an ordinary call of type `Never`. `throws` may name a
  union, and `type Errors = A | B;` is allowed (`errors.md`,
  `function.md`).
- `Option<T>` is `Some(T)` / `None`, `Result<T, E>` is `Ok(T)` /
  `Err(E)`, and `Report<E>` is declared as an enum with one variant,
  `Issued(E)`. All three are in the prelude. `try(action)` and
  `try_report(action)` produce a `Result`
  (`crates/nieve_core_lib/nv/src/outcome.nv`, `control.nv`).
- Statements end in `;`, and the final expression of a block is its
  value. `if cond { a } else { b }` is an expression, and as a
  statement it is followed by `;`
  (`docs/reference/syntax/let.md`, `overview.md`,
  `examples/packages/upload_client/src/transport/chunk.nv`).
  Comments are `//`.
- Not current: the design notes still say pattern matching is out of
  scope (`docs/errors.md` §2, `docs/callables.md` non-goals), and their
  illustrative sketches write arms with `=>` (`docs/errors.md`,
  `docs/embedding.md`, `docs/resources.md`). This document uses `->`
  for arms (see open decision 6).

## What changed from the previous draft

**The one change you asked for.** Variant and struct patterns are now
written like the call that builds the value. The previous draft
matched named fields with braces, `.Moved { x, y: 0 }`, and structs
with `Point { x: 0, y }`. Those are now `.Moved(x:, y: 0)` and
`Point(x: 0, y:)`. The doc facts behind it:

- `enum.md` says named fields use labeled arguments "not braces at the
  value site", and `struct.md` says named construction uses the same
  form for structs and enum variants.
- Calls pass `label: value` in parameter order (`call.md`), and an
  external label is part of the shape of a callable
  (`parameter.md`).
- Braces appear at a value site in exactly one place today,
  `Self { ... }` inside an `init`, and that builds a complete value
  inside the type's own initializer. It is not the public construction
  form, so it does not justify brace patterns.

**Corrections found while reading the repo.** Each of these changed
snippets or prose below:

- `match try { ... } { ... }` is removed. A trailing lambda is a
  `trailing_call`, and the grammar keeps `trailing_call` out of `if`
  conditions so that `if ready { 1 }` stays an `if`. A `match`
  scrutinee needs the same restriction (§1), so `try { ... }` is bound
  first (§8).
- The `slots.map(...)` lambda example is replaced. `List` has only
  `concat` and `get` today; `Option.map` and `Result.map` exist
  (§9).
- The host example now follows the shipped layout: a host package is
  named after its directory, and scripts import `files::io`, not
  `host::files` (`docs/embedding.md`, `examples/host/files/io.nv`,
  `examples/host/scripts/load_config.nv`). `ConfigError` is an enum
  there, so the example matches it directly (§12).
- Citations to stack plans are replaced by reference pages, because
  those stacks have landed.
- Literal patterns are integers, strings, and booleans. Floats and
  typed numeric literals (`#:UInt16(8080)`) are not in the first
  version (§2).
- Diagnostics reuse existing codes for pattern fields:
  `nv::semantic::unknown_field`, `duplicate_field`, `missing_field`,
  and `argument_label` (`examples/semantics/invalid/`).
- `Report` is an ordinary public enum, so `.Issued(error)` would
  parse as a pattern. Whether that should be allowed is a new open
  decision (14).

## 1. `match` is an expression, and it is exhaustive

**Decided.** `match` is an expression. Its type is the common type of
the arm bodies, the same way `if` already takes the type of its
branches (`docs/reference/syntax/overview.md`). It is
exhaustive: every value of the scrutinee type must be handled, or the
checker reports a hard error that lists the missing cases (§5).

Arms are written `pattern -> expr,`. A trailing comma is allowed, like
enum variants and struct fields (`docs/reference/syntax/enum.md`,
`docs/reference/syntax/struct.md`). A multi-line body is a block,
which is already an expression (`docs/reference/syntax/let.md`): the
final expression is the value; a block with no final expression has
type `Unit`.

```nieve
function label(_ slot: Slot<Int>) -> String {
    match slot {
        .Empty -> "empty",
        .Filled(value) -> "filled",
    }
}

function describe(_ slot: Slot<Int>) -> String {
    match slot {
        .Empty -> "empty",
        .Filled(value) -> {
            let text = "filled";
            text
        },
    }
}
```

- `label` and `describe` both have type `String`.
- `.Empty` and `.Filled(value)` use the leading-dot shorthand because
  the scrutinee has type `Slot<Int>`.
- The second arm of `describe` is a block whose tail is `text`.

`Slot` is the enum from `docs/reference/syntax/enum.md`: unit
`.Empty`, single payload `.Filled(T)`.

Two parsing consequences, both from `grammar.js`:

- **The scrutinee cannot end in a trailing lambda.** In `match slot {`
  the parser would otherwise read `slot { ... }` as a call with a
  trailing lambda. `if` conditions already avoid this
  (`_if_condition`), and a `match` scrutinee follows the same rule: an
  identifier, field access, call, `$$`, `$0`, or a pipeline, but not
  `name { ... }`. The same applies to the right-hand side of
  `if let`.
- **`match` is a keyword.** A variable or function named `match` stops
  being valid. `as` is already reserved, inside imports as
  `as: Alias`.

As a statement, a `match` is followed by `;`, like `if` is in
`examples/packages/upload_client/src/transport/chunk.nv`.

## 2. Patterns

### Leading-dot and qualified variants

**Decided.** Variant patterns use the same two forms as construction
(`docs/reference/syntax/enum.md`, `docs/errors.md` §2):
`.Some(x)` / `.None` when the expected type is known, and
`Option::Some(x)` / `Option::None` when it is not. Unit variants have
no parentheses in either form.

The scrutinee of a `match`, the right-hand side of `if let` / `let` /
`while let`, and a nested pattern position all supply an expected
type, so the shorthand is the usual form:

```nieve
function first(_ slot: Slot<Int>) -> Int {
    match slot {
        .Filled(value) -> value,
        .Empty -> 0,
    }
}

function first_qualified(_ slot: Slot<Int>) -> Int {
    match slot {
        Slot::Filled(value) -> value,
        Slot::Empty -> 0,
    }
}
```

Both are valid. The qualified form is useful when the scrutinee is a
union or a less specific type, or when you want the type in the arm
to be obvious.

### Patterns are construction with patterns as the arguments

**Proposed.** A pattern for a variant or a struct is written like the
call that builds it, with a pattern in each argument position.
Parentheses, `label: value` pairs, commas, and the trailing comma all
stay the same between building a value and taking it apart
(`docs/reference/syntax/enum.md`, `struct.md`, `call.md`).

| Shape | Build it | Take it apart |
| :--- | :--- | :--- |
| Unit | `Event::Started`, `.Started` | the same text |
| Positional payload | `.Tagged("beta")` | `.Tagged(label)` |
| Named fields | `Event::Moved(x: 0, y: 1)` | `Event::Moved(x:, y: 0)` |
| Struct | `Point(x: 0, y: 1)` | `Point(x: 0, y:)` |

The rules, in the order a reader meets them:

1. **Name.** The same forms as construction: `.Name` when the
   expected type is known, `Type::Name` otherwise, and `Type(...)` for
   a struct. A unit variant has no parentheses. A name followed by
   `(` is always a constructor pattern, never a binding, which also
   settles bare PascalCase names (§10).
2. **Positional payload.** One unlabeled sub-pattern, like the one
   unlabeled argument in `Slot::Filled(7)`: `.Filled(n)`,
   `.Filled(7)`, `.Filled(_)`.
3. **Named fields.** Each is `label: pattern`. Labels are the declared
   field names, written in declaration order, the same order calls
   use (`call.md`). A sub-pattern with no label on a named-field
   variant is an error, as an unlabeled argument is in construction.
4. **Label shorthand.** `label:` with nothing after it means
   `label: label`: it binds a variable named like the field. It is
   only a spelling; `.Moved(x: x, y: 0)` is the same pattern.
5. **Rest.** `..` as the last item ignores every field not written
   (`..` below).
6. **Errors reuse construction's codes.** `unknown_field`,
   `duplicate_field`, `missing_field`, and `argument_label`.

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

- `.Started` is a unit pattern, written as in `Event::Started`.
- `.Tagged(label)` binds the positional payload to `label`.
- `.Moved(x:, y: 0)` binds `x` and requires `y` to be the literal `0`.
  `x:` is shorthand for `x: x`.
- `.Moved(x:, y:)` binds both fields. It is only reachable when `y`
  is not `0`, because the arm above already covers `y: 0` (§5).

The same rule applies to the site guide's `JobState`
(`site/content/guides/enums.ts`), where `Retrying` names two fields:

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

- The guide builds this variant with `.Retrying(attempt: 2, delay: 250)`.
  The pattern has the same labels in the same order.
- `.Retrying(delay:, ..)` skips `attempt`, so it needs `..` (rule 5).
  Skipping a leading field is fine; the labels you do write stay in
  declaration order.

**Alternatives considered for a field pattern**, with `Event::Moved`:

- **`.Moved(x:, y: 0)` (Proposed).** Same shape as the call. The pun
  keeps patterns short when most fields are bound by their own name.
- **`.Moved(x: x, y: 0)`.** Valid under the proposal, and the
  fallback if the pun is not wanted (open decision 1). Needs no new
  grammar. The docs already write `Self { offset: offset }`, so
  repeating a name is normal here.
- **`.Moved(x, y: 0)`.** Rejected. `Event::Moved(x, y)` is an error in
  construction, and a bare name inside the same parentheses would mean
  both "positional payload" and "field of the same name".
- **`.Moved(x: let v, y: 0)`.** Rejected. Swift needs `let` because a
  bare identifier is an expression there. In Nieve a bare name in a
  pattern already binds (§2), so `let` would add a keyword for nothing.
- **`.Moved { x, y: 0 }`.** Rejected. This was the previous draft. It
  reads like Rust, but construction here is a call.

Precedent for the proposed shape: Swift matches enum payloads with
their labels, `case .moved(x: let x, y: 0)`. Gleam writes record
patterns as `Date(year:, ..)`, with the same label shorthand and `..`,
and allows the shorthand in calls as well. Rust and OCaml pun field
names in braces, `Point { x, y }`.

### Struct patterns

**Proposed.** A struct is matched with the same call-shaped syntax as
a named-field variant. Construction stays `Point(x: 0, y: 1)`.

```nieve
pub struct Point {
    x: Int,
    y: Int,
}

function origin(_ point: Point) -> Bool {
    match point {
        Point(x: 0, y: 0) -> true,
        Point(x:, y:) -> false,
    }
}

function on_axis(_ point: Point) -> Bool {
    match point {
        Point(x: 0, y:) -> true,
        Point(x:, y: 0) -> true,
        Point(x:, y:) -> false,
    }
}
```

`Point(x: 0, y:)` binds `y` and requires `x` to be `0`.

A pattern names *fields*, not initializer labels. For a struct with
custom `init` overloads, callers build it with the init's labels, but
a pattern uses the field names. The upload client example declares
`UploadChunk` with `let offset`, `let length`, and two `init`s
(`examples/packages/upload_client/src/transport/chunk.nv`):

```nieve
function is_first(_ chunk: UploadChunk) -> Bool {
    match chunk {
        UploadChunk(offset: 0, ..) -> true,
        UploadChunk(..) -> false,
    }
}
```

- `UploadChunk(start: 0, end_exclusive: 8)` builds one through the
  second `init`. No pattern can use `start:`, because no field has
  that name (open decision 4).
- Bindings made by a pattern are copies, so `let` or `var` on the
  field does not carry over (§4).
- A pattern is allowed wherever the same fields can be read with a
  dot, for example `chunk.offset` (open decision 4).

### Nested patterns

**Proposed.** A pattern can contain another pattern, and a
labeled field takes any pattern after its colon.

```nieve
function inner(_ value: Option<Result<Int, ParseFailed>>) -> Int {
    match value {
        .Some(.Ok(number)) -> number,
        .Some(.Err(error)) -> 0,
        .None -> 0,
    }
}

function nested_event(_ event: Option<Event>) -> Int {
    match event {
        .Some(.Moved(x:, y: 0)) -> x,
        .Some(.Moved(..)) -> 0,
        .Some(.Started) -> 0,
        .Some(.Tagged(_)) -> 0,
        .None -> 0,
    }
}
```

- `.Some(.Ok(number))` is `Option::Some` around `Result::Ok`.
- The type of `error` is `ParseFailed`.
- In `nested_event`, `.Moved(x:, y: 0)` sits inside `.Some(...)` with
  the same syntax it has at the top level.

### Literals, `_`, and bare names

**Decided.** Literal patterns are integers, strings, and booleans.
Floats and typed numeric literals such as `#:UInt16(8080)` are not
patterns in the first version. A negative integer is one literal
(`-1`), as in `grammar.js`. `_` is a wildcard: it matches any value
and binds nothing. A bare name always binds. Variants stay PascalCase,
so a snake_case name cannot be confused with a variant.

```nieve
function classify(_ value: Int) -> String {
    match value {
        0 -> "zero",
        1 -> "one",
        _ -> "other",
    }
}

function identity(_ value: Int) -> Int {
    match value {
        n -> n,
    }
}

function port_name(_ value: Int) -> String {
    match value {
        80 -> "http",
        443 -> "https",
        other -> "other",
    }
}
```

- `n` and `other` are bindings, not constants. There is no "match a
  constant in scope by writing its name" in this proposal; use a
  literal or a guard (§3).
- `_` in a pattern is not the old pipeline placeholder. Pipelines use
  `$$` (`docs/reference/syntax/pipeline.md`). `_` is also the positional
  parameter label in functions
  (`docs/reference/syntax/parameter.md`); that meaning stays on
  parameters, not on patterns.

### `as` and `..`

**Proposed.** `as` binds the whole matched value, instead of Rust's
`@`. `..` is required to ignore remaining named fields. Leaving a
field out without `..` is an error, so a newly added field does not
disappear from reviews. In construction, leaving out a required field
is `nv::semantic::missing_field`, and patterns reuse that code.

```nieve
pub struct Rect {
    width: Int,
    height: Int,
    color: String,
}

function width_of(_ rect: Rect) -> Int {
    match rect {
        Rect(width:, ..) as whole -> width,
    }
}

function missing_dots(_ rect: Rect) -> Int {
    match rect {
        Rect(width:) -> width,
    }
}

// error[nv::semantic::missing_field]: pattern for `Rect` does not
// mention `height` or `color`; write `..` to ignore the remaining
// fields
```

- `Rect(width:, ..)` binds `width` and ignores `height` and
  `color`.
- `as whole` binds the entire `Rect` to `whole`. The type of `whole`
  is `Rect`. `as` applies to the pattern on its left, so it also works
  inside another pattern: `.Some(.Moved(..) as moved)`.
- The same rule applies to named-field variants:
  `.Moved(x:, ..)` is required if `y` is omitted; `.Moved(x:)` is an
  error.
- `..` must be last. It may stand alone: `Rect(..)`, `.Moved(..)`. On
  a positional payload, `.Tagged(..)` means the same as `.Tagged(_)`.
  It is an error on a unit variant, which has nothing to ignore.
- `..` is two dots. The design notes' preferred spread is the
  ellipsis `...` (`docs/signatures.md` §10), so they do not collide.

The alternative `@` form, `rect @ Rect(width:, ..)`, is not used.

## 3. Guards

**Decided.** A guard is `if` followed by a `Bool` expression, after
the pattern and before `->`. The arm matches only when the pattern
matches and the guard is `true`. Bindings from the pattern are in
scope in the guard. `equals` is the equality operation
(`crates/nieve_core_lib/nv/src/op.nv`); import it from `nv::op` if it
is not in the prelude (`crates/nieve_core_lib/nv/src/prelude.nv`
exports `add`, `subtract`, `divide`, and `less_than`, not `equals`).

```nieve
#![scope::import(nv::op, members: [equals])]

function shape(_ rect: Rect) -> String {
    match rect {
        Rect(width:, height:, ..) if equals(width, height) -> "square",
        Rect(width:, height:, ..) -> "rectangle",
    }
}
```

- The first arm is not exhaustive by itself; the second arm covers
  every remaining `Rect`.
- A guard is not a substitute for an exhaustive pattern set. If both
  arms had a guard and some value made every guard false, that would
  be a non-exhaustive `match` (§5).

## 4. Bindings, shadowing, and `var`

**Decided.** A bare name in a pattern always introduces a binding.
Shadowing follows today's `let` rule
(`docs/reference/syntax/let.md`): a nested binding can shadow an
outer binding or parameter; its initializer (here, the scrutinee or
the payload) still sees the outer name.

```nieve
function inner_name(_ input: Option<Int>) -> Int {
    match input {
        .Some(input) -> input,
        .None -> 0,
    }
}
```

- In the first arm, `input` is the `Int` payload, not the
  `Option<Int>` parameter.
- The scrutinee expression `input` is evaluated as the parameter,
  then the arm binding shadows it.

**Proposed.** Pattern bindings are immutable, like `let`. Nieve
already has `var` for assignable locals
(`docs/reference/syntax/let.md`). An arm body may assign to an
existing `var`, but the name bound by the pattern itself is not
assignable. A `var` pattern form is not in this first version.

```nieve
function total(_ values: Option<Int>) -> Int {
    var count = 0;
    match values {
        .Some(n) -> {
            count = add(count, n);
            count
        },
        .None -> count,
    }
}
```

- `n` cannot be assigned. `count` can, because it was declared
  `var`.

## 5. Exhaustiveness and unreachable arms

**Proposed.** A `match` that is missing a possible case is a hard
error. The diagnostic lists the missing cases, in the style of
existing `nv::semantic::*` codes (`AGENTS.md`,
`crates/nieve_analysis/src/semantic/effects.rs`). An arm that can
never match, because earlier arms already cover it, is a warning, in
the same family as `nv::semantic::unreachable_code`
(`crates/nieve_base/src/diagnostic.rs`).

```nieve
function bad(_ slot: Slot<Int>) -> Int {
    match slot {
        .Filled(value) -> value,
    }
}

// error[nv::semantic::non_exhaustive_match]: `match` is not
// exhaustive
// missing cases: `.Empty`
```

```nieve
function also_bad(_ slot: Slot<Int>) -> Int {
    match slot {
        .Filled(value) -> value,
        .Empty -> 0,
        .Empty -> 1,
    }
}

// warning[nv::semantic::unreachable_pattern]: this arm is unreachable
```

A nested miss is listed the same way:

```nieve
function nested_miss(_ value: Option<Result<Int, ParseFailed>>) -> Int {
    match value {
        .Some(.Ok(number)) -> number,
        .None -> 0,
    }
}

// error[nv::semantic::non_exhaustive_match]: `match` is not
// exhaustive
// missing cases: `.Some(.Err(_))`
```

Guards do not count as covering a case by themselves. After
`Rect(width:, height:, ..) if equals(width, height)`, a
`Rect` that is not square is still missing until another arm
covers it.

The checker should use a usefulness / exhaustiveness algorithm in the
style of Maranget (see the stack sketch). That is an implementation
choice, not user-facing syntax.

## 6. `if let`, `let else`, and `while let`

### `if let`

**Decided.** `if let pat = expr { } else { }` is a conditional that
binds when the pattern matches. The `else` arm is optional in form,
but a missing `else` means the `if let` expression has type `Unit` if
it is used as an expression without a value, or you write a block for
side effects the way a single-branch `if` already works
(`crates/tree-sitter-nieve/grammar.js` makes `else` optional on
`if`). Prefer an `else` when both sides produce a value.

```nieve
function shown(_ nickname: Option<String>) -> String {
    if let .Some(name) = nickname {
        name
    } else {
        "Anonymous"
    }
}

function take_name(_ nickname: Option<String>) -> Unit {
    if let .Some(name) = nickname {
        let ignored = name;
    };
}
```

- `shown` is a `String`. The pattern `.Some(name)` is exhaustive for
  the `if` branch; `.None` takes the `else` branch.
- `take_name` uses a trailing semicolon, so it is a statement, like
  `if` in
  `examples/packages/upload_client/src/transport/chunk.nv`.

### `let else`

**Decided.** `let pat = expr else { ... }` binds when the pattern
matches. The `else` block must diverge: its type must be `Never`.
Today that means `throw(...)` (`crates/nieve_core_lib/nv/src/control.nv`,
`docs/reference/syntax/errors.md`). If `return` or `break` are added later
and also have type `Never`, they are valid here too.

```nieve
function require_name(_ nickname: Option<String>) -> String throws MissingName {
    let .Some(name) = nickname else {
        throw(MissingName())
    };
    name
}
```

- When `nickname` is `.Some(name)`, `name` is in scope after the
  `let`, as an ordinary immutable binding.
- When it is `.None`, the `else` block throws and never returns.

If the `else` block does not diverge:

```nieve
function bad_let(_ nickname: Option<String>) -> String {
    let .Some(name) = nickname else {
        "Anonymous"
    };
    name
}

// error[nv::semantic::let_else_must_diverge]: the `else` block of
// a `let` pattern must have type `Never`, but this block has type
// `String`
```

Write `if let` when both branches should produce a value. Write
`let else` when failure leaves the current function by throwing (or,
later, returning or breaking).

### `while let`

**Proposed.** `while let pat = expr { }` repeats the body while
the pattern matches. Nieve does not yet have a general `while` or
`loop` in the current syntax reference
(`docs/reference/syntax/overview.md`). This form is included so the
pattern language is complete once looping exists, and should land
with or just after a loop construct.

```nieve
function drain(_ next: function() -> Option<Int>) -> Int {
    var sum = 0;
    while let .Some(n) = next() {
        sum = add(sum, n);
    }
    sum
}
```

## 7. Arms may throw

**Proposed.** Each arm is an ordinary expression. If an arm throws,
those errors join the `throws` set of the `match`, the same way
errors join across `if` branches (inferred `throws`,
`docs/reference/syntax/errors.md`). Writable unions apply
(`docs/reference/syntax/function.md#function-types`): the `match` may
infer or declare `throws A | B`.

```nieve
function read_slot(_ slot: Slot<Int>) -> Int throws EmptySlot | Overflow {
    match slot {
        .Filled(value) -> checked_inc(value),
        .Empty -> throw(EmptySlot()),
    }
}

function checked_inc(_ value: Int) -> Int throws Overflow {
    value
}
```

- Inferred on `read_slot`: `throws EmptySlot | Overflow`.
- An arm whose body is `throw(...)` has type `Never` and does not
  constrain the success type of the `match`. The other arm supplies
  `Int`.

`if let` and `let else` follow the same rule. The `else` of `let else`
is *required* to throw (or otherwise diverge); a throwing `if let`
branch is optional.

## 8. `match try(action)`, `or_throw`, and `Report`

`try(action)` is a `Result<T, E>` and `try_report(action)` is a
`Result<T, Report<E>>` (`docs/reference/syntax/errors.md`,
`crates/nieve_core_lib/nv/src/control.nv`, `docs/errors.md` §5–§9).
Methods such as `or_throw` stay available. **Proposed:** `match try(...)` is
the main form when both the success and the error need local
handling. `.or_throw()` is the short form when the error should
propagate unchanged.

```nieve
function parsed(_ input: String) -> Int throws ParseFailed {
    match try(parse_int(input)) {
        .Ok(value) -> value,
        .Err(error) -> throw(error),
    }
}

function parsed_again(_ input: String) -> Int throws ParseFailed {
    try(parse_int(input)).or_throw()
}

function port_or_zero(_ input: String) -> Int {
    match try(parse_int(input)) {
        .Ok(value) -> value,
        .Err(_) -> 0,
    }
}

function port_or_default(_ input: String) -> Int {
    try(parse_int(input)).unwrap_or(0)
}
```

- `parsed` and `parsed_again` have the same type:
  `Int throws ParseFailed`. Prefer `or_throw` when the `Err` arm
  would only rethrow.
- `port_or_zero` handles the error locally and does not throw.
  `unwrap_or` is enough when the fallback is a constant; `match` is
  better when the `Err` payload is inspected.

With `Report`, `match` can change context and then throw the report,
which preserves provenance (`docs/errors.md` §9):

```nieve
function start(_ path: Path) -> String throws StartupFailed {
    match try_report(read_text(path)) {
        .Ok(text) -> text,
        .Err(report) -> throw(
            report
                .change_context(StartupFailed(message: "unable to start"))
                .attach("During application startup")
        ),
    }
}
```

- `start` is `String throws StartupFailed`. The original error is in
  the report's history, not in the function's `throws` clause.
- This is the `match` form of the method chain in
  `errors-stack-syntax.md` §7, which used
  `try_report(...).map_err(as_startup).or_throw()`. Both should
  remain valid. `examples/host/scripts/load_config.nv` already uses
  `map_err`.

`try { ... }` is `try` with a trailing lambda
(`docs/reference/syntax/errors.md`). A scrutinee cannot end in a
trailing lambda (§1), so write `match try { ... } { ... }` as two
steps, or use the call form `try(...)`:

```nieve
function load_or_zero(_ path: Path) -> Int {
    let outcome = try { parse_int(read_text(path)) };
    match outcome {
        .Ok(value) -> value,
        .Err(_) -> 0,
    }
}
```

The inferred type is `Int`. `read_text` and `parse_int` may throw;
`try` captures those errors into the `Result`.

## 9. Lambdas and pipelines

**Proposed.** A `match` is an ordinary expression, so it can be the
body of a lambda (`docs/reference/syntax/lambda.md`) and a pipeline
stage (`docs/reference/syntax/pipeline.md`: a stage may be "other
expressions that mention `$$`").

In a lambda, the scrutinee is usually `$0` or an explicit parameter:

```nieve
function label_of(_ slot: Option<Slot<Int>>) -> Option<String> {
    slot.map({
        match $0 {
            .Empty -> "empty",
            .Filled(_) -> "filled",
        }
    })
}

function label_explicit(_ slot: Option<Slot<Int>>) -> Option<String> {
    slot.map({ inner ->
        match inner {
            .Empty -> "empty",
            .Filled(_) -> "filled",
        }
    })
}
```

`Option.map` takes a `function(_ value: T) -> U`
(`crates/nieve_core_lib/nv/src/outcome.nv`). `List` has no `map`
today, only `concat` and `get`, so the lambda example uses `Option`.
The point is the lambda body.

In a pipeline, `$$` is the current stage's input. Automatic insertion
only fills the first *unlabeled parameter of a call*, and only when
the stage does not mention `$$` (`docs/reference/syntax/pipeline.md`). `match`
is not a call, so `values |> match { ... }` should not silently
treat the topic as the scrutinee. Write the topic explicitly:

```nieve
#![scope::import(nv::op, members: [get])]

function first(_ values: List<Int>) -> Int {
    values
        |> get(at: 0)
        |> match $$ {
            .Some(n) -> n,
            .None -> 0,
        }
}
```

- `get(at: 0)` is the current list operation
  (`crates/nieve_core_lib/nv/src/collections.nv`,
  `docs/reference/syntax/operations.md`). Insertion still applies
  there, because `get`'s first parameter is `self` / positional.
- `match $$ { ... }` is a stage that mentions `$$`, so insertion is
  disabled and the topic is the scrutinee.
- The alternative `|> $$.something` does not apply: `match` is a
  keyword expression, not a method.

A trailing-lambda form such as `|> match { .Some(n) -> n, .None -> 0 }`
would need special grammar. It is not proposed for the first
version.

## 10. `Bool` and unions

### `Bool`

**Proposed.** `true` and `false` are literal patterns. Matching a
`Bool` is exhaustive when both are present. `if` remains the usual
form (`docs/reference/syntax/overview.md`); `match` is available when
it reads better next to other arms.

```nieve
function word(_ flag: Bool) -> String {
    match flag {
        true -> "yes",
        false -> "no",
    }
}
```

### Unions from `throws` and type aliases

`throws A | B` and `type FileError = NotFound | Denied;` are writable
(`docs/reference/syntax/function.md#function-types`). After `try`, the error payload
has that union type. How to match it is **open**, because `NotFound`
and `Denied` are ordinary structs today
(`errors-stack-syntax.md` §3, `docs/reference/syntax/errors.md`), not
variants of one enum.

A closed, proposed style that needs no new kind of pattern: wrap
the errors in an enum, then match variants.

```nieve
pub enum FileError {
    NotFound { path: Path },
    Denied { path: Path },
}

function message(_ error: FileError) -> String {
    match error {
        .NotFound(..) -> "missing",
        .Denied(path:) -> "denied",
    }
}
```

A more direct style, **open**, would match a union of struct types by
their constructors, reusing the call-shaped struct patterns from §2:

```nieve
type FileError = NotFound | Denied;

function message(_ error: FileError) -> String {
    match error {
        NotFound(..) -> "missing",
        Denied(path:) -> "denied",
    }
}
```

That is type-case matching, not variant matching. It needs rules for
disjointness, exhaustiveness of a union, and whether a typo like
`Notfound(..)` is `unknown_variant`, `unknown_type`, or
`unknown_pattern`. This proposal does not adopt it for the first
version. Until that is decided, prefer an enum, or handle a union
payload without opening it (`.Err(_)` / `.Err(error)` passed to a
function).

Do not treat a bare PascalCase *name* in a pattern as a type test
when that name is also a usable binding: bare names always bind
(§2). A type or variant pattern must be identifiable as such: a
leading dot, a qualified name, or a call-shaped `Name(...)`. A name
followed by `(` is never a binding, so `NotFound(..)` cannot be
mistaken for a variable called `NotFound`.

## 11. Deferred: `|` alternatives and ranges

**Not in the first version.** They are shown here so the later shape
is visible, and so we do not invent a conflicting spelling.

Or-patterns would share one arm across several patterns:

```nieve unchecked
// Deferred. Not in this version.
function sign(_ value: Int) -> String {
    match value {
        1 | 2 | 3 -> "small",
        _ -> "other",
    }
}

function start_or_tag(_ event: Event) -> String {
    match event {
        .Started | .Tagged(_) -> "header",
        .Moved(..) -> "body",
    }
}
```

Range patterns would cover a contiguous literal span:

```nieve unchecked
// Deferred. Not in this version.
function kind(_ value: Int) -> String {
    match value {
        0..10 -> "small",
        10..100 -> "medium",
        _ -> "large",
    }
}
```

The exact range spelling (`0..10` vs `0..=9`, whether the end is
inclusive) would be decided with that later work. A range sits between
two literals, while the rest pattern `..` stands alone as the last item
of a constructor pattern, so the two do not compete for the token. Until then, write
a guard (`n if less_than(n, 10)`) or list literals.

## 12. End-to-end: commands over a host config

A script reaches only what it imports. A host package is a set of
`.nv` modules under a name the host chooses, and a script imports it
like any other package (`docs/embedding.md`,
`examples/host/scripts/load_config.nv`). Here the host package is the
directory `files`, with a module `io`. It extends the shipped
`examples/host/files/io.nv`, whose `ConfigError` is already an enum, by
giving two variants fields so there is something to bind.

Host package `files`, file `io.nv`:

```nieve
#![scope::import(nv::fs, types: [Path])]

pub enum ConfigError {
    NotFound { path: Path },
    Invalid { reason: String },
}

pub struct Config {
    port: Int,
}

pub function read_file(_ path: Path) -> String throws ConfigError;

pub function parse_config(_ text: String) -> Config throws ConfigError;
```

Bodies are omitted; the host implements them
(`docs/embedding.md`).

Script `dispatch.nv`:

```nieve
#![scope::import(files::io, members: [read_file, parse_config])]
#![scope::import(files::io, types: [Config, ConfigError])]
#![scope::import(nv::fs, types: [Path])]

pub enum StartupFailed {
    Boot,
}

pub enum Command {
    Start,
    Stop,
    Listen { port: Int },
}

function load(_ path: Path) -> Config throws ConfigError {
    parse_config(read_file(path))
}

function describe(_ error: ConfigError) -> String {
    match error {
        .NotFound(..) -> "missing configuration",
        .Invalid(reason:) -> reason,
    }
}

function port_or_default(_ path: Path) -> Int {
    match try(load(path)) {
        .Ok(Config(port:)) -> port,
        .Err(.NotFound(..)) -> 8080,
        .Err(.Invalid(..)) -> 0,
    }
}

function start(_ path: Path) -> Config throws StartupFailed {
    match try_report(load(path)) {
        .Ok(config) -> config,
        .Err(report) -> throw(
            report
                .change_context(StartupFailed::Boot)
                .attach("During application startup")
        ),
    }
}

function run(_ command: Command, _ path: Path) -> Int throws StartupFailed {
    match command {
        .Start -> start(path).port,
        .Stop -> 0,
        .Listen(port:) if less_than(port, 0) -> 8080,
        .Listen(port:) -> port,
    }
}
```

- `describe` matches an enum with a named-field variant. `.NotFound(..)`
  ignores the path; `.Invalid(reason:)` binds the one field, so no `..`
  is needed.
- `port_or_default` uses `match try(...)` and does not throw. The
  nested `.Ok(Config(port:))` is a variant pattern around a struct
  pattern, and the three arms cover `Ok` and both `Err` variants.
- `start` matches a `Report` and rethrows a new classification. The
  `Boot` variant mirrors `examples/host/scripts/load_config.nv`.
- `run` matches a named-field variant, with a guard on `.Listen`. The
  unguarded `.Listen(port:)` keeps the `match` exhaustive.
- Every pattern here is the shape of the call that builds the value:
  `.Listen(port: 8080)` builds it, and `.Listen(port:)` takes it apart.

Check the script with `nieve check dispatch.nv --host path/to/files`
(`docs/embedding.md`: the host directory names the package).

## Not in this proposal

- **`|` or-patterns and range patterns.** Shown in §11 as deferred.
- **Rust's `@` binder.** This proposal uses `as` instead.
- **Brace patterns.** `.Moved { x, y: 0 }` and `Point { x, y }` from the
  previous draft are gone. Patterns follow the call that builds the
  value.
- **Type-case matching on unions of structs.** Sketched in §10 and
  left open. Prefer an enum for the first version.
- **`var` bindings in patterns.** Pattern bindings are immutable;
  assign to an existing `var` in the arm body.
- **List, map, or slice patterns.** Collections already have
  operations such as `get`
  (`docs/reference/syntax/operations.md`). Pattern forms for them
  can wait.
- **Float and typed numeric literal patterns.** Integers, strings, and
  booleans only.
- **Patterns in function parameters** (`function f(.Some(x): Option<Int>)`).
- **A label shorthand in calls.** Gleam allows `date(year:, month:)`.
  This proposal adds the shorthand to patterns only; calls are not
  changed here.
- **`effect E` generics and handlers, attribute elements, UFCS, the
  `T?` shorthand, and dedicated `error` declarations.** Those stay
  with the earlier stacks and docs.
- **A special pipeline `|> match { ... }` without `$$`.** Use
  `|> match $$ { ... }` (§9).

## Already decided

- `match` is an expression and is exhaustive.
- Arms are `pattern -> expr,` with a trailing comma allowed. Multi-line
  bodies use `{ }` blocks.
- Leading-dot variant patterns (`.Some(x)`, `.None`) when the type is
  known; qualified `Option::Some(x)` / `Option::None` also valid. No
  parentheses on a unit variant.
- Variant and struct patterns are call-shaped, like construction:
  parentheses and `label: pattern`, never braces. The exact label
  spelling is **Proposed**, not decided (open decisions 1, 3, 5).
- Guards use `if`.
- `_` is a wildcard. A bare name always binds.
- Literal patterns: integers, strings, and booleans.
- `if let pat = expr { } else { }`.
- `let pat = expr else { ... }`, where the `else` block must have type
  `Never`. A non-diverging `else` is a compile error.

## Open decisions

1. **Label shorthand.** Proposed: `.Moved(x:, y: 0)`, where `x:` means
   `x: x`, as Gleam does. Fallback: write `x: x` every time and add no
   new grammar. Adopt the shorthand? If so, should calls accept it too
   (`Event::Moved(x:, y:)`), or stay patterns-only?
2. **`as` vs some other binder.** Proposed: `as` to bind the whole
   value (`Rect(..) as rect`), not Rust's `@`. Adopt?
3. **`..` required** to ignore remaining named fields on structs and
   named-field variants, with a hard error (`missing_field`)
   otherwise. Adopt?
4. **Struct patterns use field names**, even when a struct has custom
   `init`s with other labels, and are allowed wherever the fields can
   be read with a dot. Is that right, or should a struct with a custom
   `init` need an explicit opt-in before it can be destructured?
5. **Label order.** Proposed: labeled sub-patterns follow declaration
   order, like call arguments (`call.md`). Rust and Swift allow any
   order in a pattern. Which?
6. **Arm arrow.** This document uses `pattern -> expr`. The design
   notes' sketches use `pattern => expr`. `->` is already the lambda
   header and the function return arrow, and `=>` would be new. Keep
   `->`?
7. **Nested patterns** such as `.Some(.Ok(v))` and
   `.Ok(Config(port:))`. Adopt?
8. **Missing cases** are hard errors that list the missing patterns;
   unreachable arms are warnings. Adopt this severity split?
9. **`while let`.** Proposed once loops exist. Ship it with
   `match`, or wait for a `while` / `loop` stack?
10. **Throwing arms** join `throws` like `if` branches, including
    writable `throws A | B`. Adopt?
11. **`match try(action) { .Ok(v) -> ..., .Err(e) -> ... }`** as the
    main error-handling form, alongside `.or_throw()` and `Report`
    methods. Adopt?
12. **Pipelines:** proposed `x |> match $$ { ... }`, and no special
    `|> match { ... }` insertion form in v1. Adopt?
13. **Matching a union of struct types** (`NotFound | Denied`) by
    constructor, `NotFound(..) -> ...`. Deferred in favor of wrapping
    an enum, or specified in this stack?
14. **Matching `Report`.** `Report<E>` is a public enum with one
    variant, `Issued(E)`, so `.Issued(error)` is a legal pattern by
    the rules above. Allow it, or keep `Report` opaque and read it
    through `error()` and the attach methods?
15. **Immutable pattern bindings only**, with no `var` pattern
    syntax in v1. Adopt?
16. **No `|` alternatives and no ranges** in the first version, as
    shown in §11. Confirm they stay deferred.
17. **Constants in patterns.** Bare names always bind, so a `const`
    must be written as a literal or a guard. Is a path pattern such
    as `http::HTTP_PORT` wanted later?
18. **Irrefutable destructuring without `else`.**
    `let Point(x:, y:) = point;` cannot fail, so it could be allowed
    like `let`. Only refutable patterns would need `else`. Adopt?

## Stack sketch

Everything this depends on is now on `main`: enums with `.Some` and
named-field variants, inherent methods, function types, lambdas,
`Never` / `throw`, `Option` / `Result` / `try` / `Report`, and
pipelines. The PRs below branch from `main` (`588bfe5`) and no longer
wait on other stacks.

Draft PRs, managed with `gh stack`, in a clean worktree of `main`:

1. **Grammar.** Parse `match`, arm lists, `if let`, `let else`, and
   the pattern forms in §2. Reuse the call grammar for patterns:
   `variant_shorthand`, qualified names, and `call_expression` already
   have a callee and an `argument_list`, so constructor patterns are
   the same shape with a pattern in each `argument`, plus the label
   shorthand (`label:`), `..`, `as`, and guards. `match` becomes a
   keyword, so a variable named `match` stops parsing. The scrutinee
   uses the same restriction as an `if` condition (`_if_condition`),
   which keeps `trailing_call` out; otherwise `match slot { ... }`
   reads as the call `slot { ... }`. No checking yet. Files:
   `crates/tree-sitter-nieve/grammar.js` and generated parser files,
   `crates/nieve_syntax/src/ast.rs`,
   `crates/nieve_syntax/src/ast/lower.rs`,
   `crates/nieve_syntax/src/highlight.rs`,
   `editors/nvim/queries/nieve/highlights.scm`. Tests: parse, lower,
   reparse, recovery, and the `site` highlighter
   (`site/src/lib/nieve-highlight.ts`). `mise run nvim:test`.
2. **Pattern HIR.** Lower patterns into a small, explicit IR
   (constructor, labeled field, literal, binding, wildcard, rest,
   `as`, guard) that later PRs share. Keep it per-item: patterns live
   on the body that contains them (`function_body` / `item_ast`), not
   on a package-wide index.
3. **Binding and resolution.** Introduce pattern bindings in scope,
   with shadowing as in `let`. `_` does not bind. Qualified and
   leading-dot variants resolve against the scrutinee type
   (`enum_data`, `struct_data`, `module_scope`), and a label resolves
   against the variant's or struct's declared fields. Reuse
   `unknown_variant`, `unknown_field`, `duplicate_field`,
   `missing_field`, and `argument_label`. Diagnose a bare name that was
   meant as a constant.
4. **Type checking.** The scrutinee and patterns must agree. Arm
   bodies must agree with each other and with the expected type of
   the `match`. Nested patterns, struct patterns, and literals get
   the same `argument_type` / `cannot_infer_*` family already used
   for construction. Thrown errors from arms join `function_effects`
   like `if`.
5. **Exhaustiveness.** Implement usefulness and exhaustiveness
   (Maranget, "Warnings for pattern matching", or an equivalent
   constructor-matrix algorithm). Hard error
   `nv::semantic::non_exhaustive_match` listing missing cases;
   warning `nv::semantic::unreachable_pattern` for unused arms.
   Guards do not by themselves exhaust a constructor. Tests for
   enums, `Option` / `Result`, nested patterns, `Bool`, and literals.
6. **`if let`, `let else`, and (when loops exist) `while let`.**
   Desugar or check in terms of the same pattern IR. `let else`
   requires the `else` block to have type `Never`;
   `nv::semantic::let_else_must_diverge` when it does not. Tests
   include the compile-error snippet in §6.
7. **Diagnostics and LSP.** Codes, messages, and spans for the
   errors above. Missing-case lists should be stable and readable.
   Hover and go-to-definition on bindings, variants, and fields in
   patterns, through `Snapshot` (`crates/nieve_session/src/ide.rs`,
   `crates/nieve_lsp`, `crates/nieve_analysis/src/db/ide.rs`).
   Completions for remaining variant names in a `match`, and for field
   labels inside a constructor pattern, as the latest `main` commit
   does for enum record-variant constructors.
8. **Docs, examples, and guide.** A syntax page,
   `docs/reference/syntax/match.md`, listed in
   `docs/reference/syntax/meta.json` and `overview.md`, plus
   `examples/syntax/valid/match_*.nv` and invalid examples under
   `examples/semantics/invalid/`. Replace the "out of scope" text in
   `docs/errors.md` §2 and the non-goals row in `docs/callables.md`,
   and rewrite the `=>` sketches in `docs/errors.md`,
   `docs/embedding.md`, and `docs/resources.md` to the syntax that
   lands. Add a guide, for example `site/content/guides/matching.ts`,
   registered in `site/content/guides/index.ts`. `rumdl check`
   (MD013 at 100).

Acceptance: the snippets in this document type-check, minus those
marked deferred or open; missing-case diagnostics list the cases
shown in §5; `let else` without `Never` fails as in §6; every pattern
snippet is the call that builds the value with patterns for
arguments; checks in `docs/reference` and `examples/` pass.
