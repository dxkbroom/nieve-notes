# 03. Type tests, narrowing, and matching unions

Part of the [control flow proposal](00-overview.md). Builds on
[01 match and patterns](01-match-and-patterns.md). The contract attributes this relies on are
shared with [05](05-return-give-and-calls-in-place.md).

## Examples

### `match` directly on a union of structs

```nieve
pub struct IoError {
    path: Path,
}

pub struct ParseError {
    line: Int,
    message: String,
}

pub struct Timeout {}

function read_count(_ path: Path) -> Int throws IoError | ParseError {
    parse_int(read_text(path))
}

function explain(_ error: IoError | ParseError | Timeout) -> String {
    match error {
        IoError(..) -> "cannot read",
        ParseError(line: 1, message:) -> message,
        ParseError(message:, ..) -> message,
        Timeout() -> "timed out",
    }
}

function count_or_zero(_ path: Path) -> Int {
    match try(read_count(path)) {
        .Ok(count) -> count,
        .Err(IoError(..)) -> 0,
        .Err(ParseError(..)) -> -1,
    }
}
```

- A struct pattern is also a type test: `IoError(..)` matches when the value is an `IoError`.
- Exhaustiveness runs over the union's members. Dropping the `Timeout()` arm is
  `non_exhaustive_match` with `missing cases: Timeout(..)`.
- `try(read_count(path))` has type `Result<Int, IoError | ParseError>`, so `.Err(...)` takes
  member patterns directly. No wrapping enum is needed.
- `Timeout()` matches a struct with no fields, the way `Timeout()` builds one.

### Enums inside a union

```nieve
pub enum ConfigError {
    NotFound { path: Path },
    Invalid { reason: String },
}

function explain_config(_ error: ConfigError | Timeout) -> String {
    match error {
        ConfigError::NotFound(..) -> "missing",
        .Invalid(reason:) -> reason,
        Timeout() -> "timed out",
    }
}
```

- An enum member is covered when all of its variants are covered.
- A leading-dot variant resolves when exactly one union member has a variant with that name.
  Otherwise, qualify it.

### `is<T>(value)` and flow narrowing

```nieve
function size_of(_ value: String | Int) -> Int {
    if is<String>(value) {
        length(value)
    } else {
        value
    }
}

function needs_text(_ value: String | Int) -> String {
    if not(is<String>(value)) {
        return "number";
    };
    value
}
```

- `is<T>(value)` is a named type test, not infix syntax (`docs/contracts.md` §3).
- In the `true` branch, `value` has type `String`. `is<T>` is a complete test, so the `false`
  branch narrows to `Int`.
- After a branch that cannot fall through, here `return`, the rest of the block keeps the
  narrowing.

### A user predicate with a narrowing contract

```nieve
#[contract::implies(when: returned(true), condition: is<User>(value))]
function is_user(_ value: User | Guest) -> Bool {
    is<User>(value)
}

function greet(_ visitor: User | Guest) -> String {
    if is_user(visitor) {
        visitor.name
    } else {
        "hello"
    }
}
```

- The checker verifies the contract against the body before callers rely on it.
- A user predicate narrows only the `true` branch. In the `else` branch, `visitor` is still
  `User | Guest`, because a one-way implication does not prove its converse.

### What cannot be tested

```nieve
function bad_test(_ value: Any) -> Bool {
    is<Vec<Int>>(value)
}
// error[nv::semantic::type_test_unsupported]: `Vec<Int>` cannot be tested
// at run time; type arguments are not kept. Test `Vec` with a pattern or
// narrow the value before it is erased

#[contract::implies(when: returned(true), condition: is<User>(value))]
function lying(_ value: User | Guest) -> Bool {
    true
}
// error[nv::contract::unverified]: this function returns `true` on a path
// where `is<User>(value)` does not hold
```

## Rules

1. **Struct patterns are type tests.** On a scrutinee whose type is a union, `Name(...)` matches
   when the value's type is `Name` and the sub-patterns match. On a non-union scrutinee, a struct
   pattern of another type is a type error.
2. **Union exhaustiveness.** A union is covered when every member is covered. A struct member is
   covered by an unguarded `Name(..)` or an equivalent field set. An enum member is covered by all
   of its variants. `_` covers everything left.
3. **Variant names in unions.** `.Name` resolves when exactly one member enum has `Name`; otherwise
   write `Type::Name`. Two members both called `Name` must be qualified by module path.
4. **`is<T>(value)`.** A prelude intrinsic in `nv::control`:
   `function is<T>(_ value: Any) -> Bool`. It works only on runtime-representable types: structs,
   enums, and primitives without type arguments. Generic arguments are erased
   (`type_test_unsupported`).
5. **Narrowing.** In the `true` branch, the tested binding's type is the intersection of its type
   with `T`. In the `false` branch, `T` is removed, because `is<T>` is a complete test. Narrowing
   joins through `else if`, `not(...)`, and early exits that have type `Never`.
6. **Stable places only.** Narrowing applies to parameters, `let` bindings, and `let` fields
   reached through them. A `var` binding narrows until its next assignment, or until it is passed
   with `&` ([09](09-mutation.md)). A lambda that is not called in place drops the narrowing for
   captured `var`s.
7. **The narrowing contract.** `#[contract::implies(when: ..., condition: ...)]` is a
   compiler-known attribute in this batch. `when:` takes `returned(true)`, `returned(false)`, or
   `returned_normally()`. `condition:` takes `is<T>(parameter)`. The checker verifies it
   (`nv::contract::unverified`). User predicates narrow one way only.
8. **Interaction with patterns.** A guard may narrow: in `x if is<String>(x) -> ...`, the arm body
   sees `x: String`. A guarded arm still does not count toward exhaustiveness.

## Repo notes

- `docs/contracts.md` §3 sketches exactly this `is<T>` and narrowing behavior. Section 2 says the
  quotation mechanism for `value` inside attributes is unresolved. This batch fixes it: attribute
  arguments name parameters by their binding name, and the checker stores parameter IDs.
- `docs/contracts.md` writes the diagnostic as `contract.invocation_count`. This batch uses
  `nv::contract::*`, in the same style as `nv::semantic::*`.
- `not`, `length`, and `and` appear in design-doc sketches but are not in the bundled `nv`
  package. `not` is added with this file; `length` stands for any string operation.
- The earlier pattern docs proposed wrapping unions in an enum. This file replaces that.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Struct patterns are type tests; `match` works on unions of structs | Decided |
| 2 | Exhaustiveness over union members | Decided |
| 3 | Replace the "wrap in an enum" pick | Decided |
| 4 | `is<T>(value)` with flow narrowing, in this batch | Decided |
| 5 | The narrowing contract (`contract::implies`) lands with it | Decided |
| 6 | Leading dot in a union resolves when exactly one member has the variant | Proposed |
| 7 | `is<T>` lives in `nv::control` and the prelude; `not` joins `nv::op` | Proposed |
| 8 | `var` bindings narrow until the next assignment or `&` use | Proposed |
| 9 | Diagnostic names `type_test_unsupported`, `nv::contract::unverified` | Proposed |
