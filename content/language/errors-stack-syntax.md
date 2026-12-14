# How the next errors stack would look in Nieve

A design showcase for people writing Nieve: enums, function types, `throw` /
`Never`, inherent methods and dot-calls, `Option` / `Result` used through
those methods, `try`, and `Report` / `try_report`. This is not an
implementation plan and it does not change the language yet.

Sources are the tree at `main` (`a7a93b5`). **Current** means the parser and
checker already accept the construct; each such snippet is cited. **Proposed**
means the feature is new, or the spelling is not in today's grammar; the form
follows `docs/errors.md`, `docs/signatures.md`, `docs/effects.md`, and
`docs/callables.md` unless a note says otherwise.

Rules of today's syntax that every snippet obeys, even in proposed sections:
functions are introduced with `function` (not `fn`;
`docs/reference/syntax/function.md`); string literals have type `String` (not
`Text`; `crates/nieve_core_lib/nv/src/text.nv`); calls use labels or `_`
positional parameters (`docs/reference/syntax/parameter.md`,
`docs/reference/syntax/call.md`); computations use named operations such as
`less_than` and `add`, not symbolic operators
(`docs/reference/syntax/operations.md`). Pipelines, `if` / `else`
(`docs/reference/syntax/overview.md`), `throws`, `throw`, and `Never` are
already current.

Method syntax is first-class. Members on a type are called with
`value.method(args)`. The pipeline `|>` stays for free functions and for
composition (including `value |> _.method(args)`). `docs/callables.md` §6–§7
already treats pipelines as complementary rather than mandatory; this showcase
follows that, and does not treat "prefer `|>` over methods" as a rule.

## 1. Enums

There is no `enum` declaration today. Types in `nv::outcome` are opaque
primitives:

```nieve
// crates/nieve_core_lib/nv/src/outcome.nv
#[compiler::primitive("option")]
pub type Option<T>;

#[compiler::primitive("result")]
pub type Result<T, E>;
```

This stack replaces those primitives with ordinary enums, still named
`Option` and `Result`, still re-exported by the prelude
(`crates/nieve_core_lib/nv/src/prelude.nv`). User code can declare the same
kind of type. Enum (and struct) bodies stay strictly for variants, fields,
and initializers; methods live in separate `impl` blocks (§4).

**Proposed.** Enum declarations, variant payloads, and construction. The
layout follows `docs/errors.md` §2 (PascalCase variants, commas like a
struct). An alternative without commas appears in `docs/generics.md`.

```nieve
pub enum Color {
    Red,
    Green,
    Blue,
}

pub enum Slot<T> {
    Empty,
    Filled(T),
}

pub enum Either<A, B> {
    Left(A),
    Right(B),
}
```

**Decided.** When an expected type is already known, write the contextual
leading-dot shorthand from `docs/errors.md` §2: `.Filled(7)`, `.Empty`,
`.Some("snow")`, `.None`. The same idea already appears in attribute
examples such as `method: .get` in `docs/attributes.md`. When no expected
type is known, use the qualified form `Slot::Filled(7)` / `Option::Some(x)`,
which reuses today's `Type::name(...)` call syntax
(`docs/reference/syntax/call.md`, `docs/reference/syntax/struct.md`).
`docs/callables.md` §7 notes that PascalCase variants and contextual
`.Some` do not conflict lexically with snake_case member names.

Expected type is known in a return type, a `let` annotation, a parameter or
argument, a struct field, a `throw` whose error type is known, and an `if`
branch whose result type is known:

```nieve
function vacant() -> Slot<Int> {
    .Empty
}

function occupied() -> Slot<Int> {
    .Filled(7)
}

function tag(_ flag: Bool) -> Either<Int, String> {
    if flag {
        .Left(1)
    } else {
        .Right("no")
    }
}

function named(_ nickname: Option<String>) -> Option<String> {
    nickname
}

function example() -> Option<String> {
    let nickname: Option<String> = .None;
    named(.Some("snow"))
}
```

- `vacant` / `occupied` / `tag` infer the variant from the declared return
  type. `.Empty` and `.None` follow `docs/errors.md` (no parentheses on a
  unit variant in the shorthand). Whether the qualified form is
  `Slot::Empty` or `Slot::Empty()` is still open.
- `let nickname: Option<String> = .None` checks against the annotation
  (`docs/reference/syntax/let.md`).
- `named(.Some("snow"))` uses the parameter type `Option<String>`.

Without an expected type, the shorthand is an error and the qualified form
is required. A payload can still supply a type argument; a unit variant
often cannot:

```nieve
function inferred_some() -> Option<String> {
    let name = Option::Some("snow");
    name
}

function needs_annotation() -> Option<String> {
    let nickname = .None;
    nickname
}

function needs_qualification() -> Option<String> {
    let nickname = Option::None;
    nickname
}

// Inferred: `name` is `Option<String>` from the payload.
//
// error[nv::semantic::cannot_infer_type_argument]: cannot infer the
// variant `.None` without an expected type
// (same family as `keep([])` in docs/reference/syntax/generics.md;
// a more specific `nv::semantic::cannot_infer_variant` is also possible)
//
// `Option::None` is equally missing `T` unless an annotation or explicit
// type argument supplies it, for example
// `let nickname: Option<String> = .None`.
```

A mismatched payload is today's argument-type error. The return type makes
`.Filled` legal as a variant, but not the argument:

```nieve
function bad() -> Slot<Int> {
    .Filled("seven")
}

// error[nv::semantic::argument_type]: expected `Int`, found `String`
```

An unknown variant should read like an unknown callable:

```nieve
function missing() -> Slot<Int> {
    .Maybe(1)
}

// error[nv::semantic::unknown_variant]: no variant `Maybe` on `Slot`
// (new code; alternatively reuse `nv::semantic::unknown_function`)
```

Importing an enum uses the existing `types:` selector
(`docs/reference/syntax/overview.md`, `docs/modules.md`):

```nieve
#![scope::import(palette::color, types: [Color])]

function favorite() -> Color {
    .Blue
}
```

Multi-field payloads could be positional (`Range(Int, Int)`) or labeled
like struct fields (`Range(low: Int, high: Int)`); see the open decisions
at the end. Variance (`enum Option<+T>` in `docs/generics.md`) is not
needed for the first cut.

## 2. Function types and function values

Today a function name in a value position is not a typed value. Passing
`despawn` or storing it in a local and calling it reports
`nv::semantic::not_callable` (`crates/nieve_analysis/src/semantic/resolve.rs`):

```nieve
// examples/host/engine/world.nv (current host package)
pub function despawn(_ id: Int) -> Int;

function apply(_ action: Int, _ id: Int) -> Int {
    action(id)
}

// error[nv::semantic::not_callable]: `action` is a parameter, not a function
```

**Proposed.** A function type is a bodyless signature introduced with
`function`, as in `docs/signatures.md` §6. Parentheses stay parameter lists,
not grouping. Labels, defaultability, the return type, and `throws` are part
of the type.

```nieve
function apply(
    _ action: function(_ id: Int) -> Int,
    _ id: Int
) -> Int {
    action(id)
}

function after_despawn() -> Int {
    apply(despawn, 7)
}
```

- `despawn` satisfies `function(_ id: Int) -> Int`. The call is
  `apply(despawn, 7)`, both parameters positional, like
  `docs/reference/syntax/parameter.md`.
- `action(id)` is a call through a value. It keeps the same argument syntax
  as a named function: here the one parameter is positional.

Effects travel with the type. A function that throws does not inhabit an
infallible function type:

```nieve
struct WorldError {}

pub function despawn(_ id: Int) -> Int throws WorldError;

function apply(
    _ action: function(_ id: Int) -> Int throws WorldError,
    _ id: Int
) -> Int throws WorldError {
    action(id)
}
```

- `apply(despawn, 7)` is `Int throws WorldError`.
- If `apply`'s parameter were `function(_ id: Int) -> Int` (no `throws`),
  passing `despawn` would be rejected: the value may throw `WorldError`, but
  the type promises none. A likely diagnostic:

```text
error[nv::semantic::escaping_error]: this function throws `WorldError`,
but the expected type allows no errors
```

  (`nv::semantic::escaping_error` is the current code for a throws ceiling;
  `crates/nieve_analysis/src/semantic/effects.rs`.)

Storing a function in a local uses today's `let` annotation
(`docs/reference/syntax/let.md`):

```nieve
function after_despawn(_ id: Int) -> Int throws WorldError {
    let action: function(_ id: Int) -> Int throws WorldError = despawn;
    action(id)
}
```

A richer type, also from `docs/signatures.md` §6, keeps labels and a
defaultable slot:

```nieve
type Connector = function(host: String, port: Int = default)
    -> Connection throws NetworkError;

function dial(_ connect: Connector) -> Connection throws NetworkError {
    connect(host: "example.org")
}
```

`= default` in the type means "this argument may be omitted"; the concrete
function supplies the expression. `docs/generics.md` sometimes writes a
shorter `(InputEvent) -> ReadError`. That form drops labels and `throws`,
and is not the preferred direction in `docs/signatures.md`.

Passing one overload of a family, and whether an unlabeled positional
adapter is inferred, are left open in `docs/signatures.md` §7 and §9.
`effect E` generics, as in `docs/effects.md`, are not in this stack; a
thrown error in a function type is an ordinary type parameter or a concrete
type, the way `throw<E>` already is
(`crates/nieve_core_lib/nv/src/control.nv`).

## 3. Never and `throw`

This section is mostly already on `main`. `Never` and `throw` live in the
bundled package and the prelude.

```nieve
// crates/nieve_core_lib/nv/src/core.nv
pub type Never;

// crates/nieve_core_lib/nv/src/control.nv
#[compiler::intrinsic("control.throw")]
pub function throw<E>(_ error: E) -> Never throws E;
```

Error values are ordinary structs today. `docs/errors.md` §3 calls a
dedicated `error` declaration illustrative only; this stack keeps structs.

```nieve
// Pattern from examples/packages/upload_client/src/transport/chunk.nv
pub struct InvalidPort {
    value: Int,
}

function parse_port(_ value: Int) -> Int throws InvalidPort {
    if less_than(value, 0) { throw(InvalidPort(value: value)); };
    if less_than(65535, value) { throw(InvalidPort(value: value)); };
    value
}
```

- `throw(...)` is an ordinary call. It has type `Never` and throws
  `InvalidPort`.
- In the `if` bodies above, `throw` is a statement (trailing semicolon), so
  each branch has type `Unit`, as in `chunk.nv`.
- Written as a tail expression, `Never` fills the other branch's type:

```nieve
function parse_port(_ value: Int) -> Int throws InvalidPort {
    if less_than(value, 0) {
        throw(InvalidPort(value: value))
    } else {
        if less_than(65535, value) {
            throw(InvalidPort(value: value))
        } else {
            value
        }
    }
}
```

- Each `if` is inferred as `Int throws InvalidPort`.
- Omitting `throws InvalidPort` still infers it. Hover and inlay hints show
  `throws InvalidPort`, as `docs/errors.md` §3 ("Inference versus contracts")
  and the current `inferred_throws` hints already do.

If the thrown type were an enum with an expected type, the shorthand from
§1 would apply inside `throw` as well, for example `throw(.Empty)` when the
function `throws Slot<Int>`. That is the same "expected type is known"
rule, not a special form of `throw`.

`throws Never` is the explicit infallible contract, already enforced:

```nieve
function read() -> Int throws Never {
    1
}

function fail() -> Int throws Never {
    throw(InvalidPort(value: -1))
}

// error[nv::semantic::escaping_error]: this expression throws `InvalidPort`,
// but the declaration allows `Never`
```

A declared `throws` is a ceiling, not a union you can write yet. Today's
grammar gives `throws` a single type name
(`crates/tree-sitter-nieve/grammar.js`). The checker already *displays*
inferred unions as `throws Invalid | Timeout`
(`crates/nieve_analysis/src/semantic/types.rs`). Composing several errors
is inferred when the clause is omitted:

```nieve
function load(_ value: Int) -> Int {
    parse_port(value)
}

// Inferred (current display): throws InvalidPort
```

Code after a `throw` on the same path is already a warning
(`docs/errors.md` §3; `nv::semantic::unreachable_code`):

```nieve
function fail() -> Int {
    throw(InvalidPort(value: 0));
    10
}

// warning[nv::semantic::unreachable_code]: this code is unreachable
```

**Proposed** for this stack is treating `Never` as acceptable wherever a
value of some type `T` is required, so `throw` works in expression
position, not only as a statement. After the method step in §4–§5, that
looks like:

```nieve unchecked
function first_or_throw<T, E>(_ values: List<T>, _ error: E) -> T throws E {
    (values |> get(at: 0)).unwrap_or(throw(error))
}
```

`get` is current (`crates/nieve_core_lib/nv/src/collections.nv`,
`docs/reference/syntax/operations.md`): `List<T> |> get(at: 0)` is
`Option<T>`, and `get` remains a free operation, so `|>` is the right
tool. `unwrap_or` is an inherent method on `Option` (§5).
`throw(error)` has type `Never throws E` and stands in for the `T`
default.

Default parameters still cannot throw (`docs/reference/syntax/parameter.md`):

```nieve
function retry(count: Int = parse_port(-1)) -> Int {
    count
}

// error[nv::semantic::escaping_error]: default or constant expressions
// cannot throw `InvalidPort`
```

## 4. Method declarations and dot-call syntax

Today a type does not declare inherent methods. What exists is operation
conformance: `pub impl<T> nv::op::get for List<T> { function get(self, ...)
-> Option<T>; }` (`crates/nieve_core_lib/nv/src/collections.nv`,
`docs/reference/syntax/operations.md`). The first parameter is a bare
`self`. Calls go through the operation name or a pipeline, not
`value.get(at: 0)` as a method.

The grammar does not yet have method calls.
`field_expression` is field access only, `base.name`, and a
`call_expression` callee is an identifier, a qualified name, or `Self`
(`crates/tree-sitter-nieve/grammar.js`). So `user.name` is current, and
`user.display_name()` is not.

**Proposed.** Inherent methods are declared in a separate Rust-style `impl`
block, as in `docs/callables.md` §7. The type declaration itself stays a
bag of fields, variants, and initializers. A receiver parameter makes the
callable an instance method; no `static` keyword is needed. Associated
functions without a receiver are called on the type.

```nieve
pub struct User {
    name: String,
}

impl User {
    function new(_ name: String) -> User {
        User(name: name)
    }

    function display_name(self) -> String {
        self.name
    }
}

function show(_ user: User) -> String {
    user.display_name()
}

function created() -> User {
    User::new("snow")
}
```

- `user.display_name()` is the ordinary instance-method call.
- `User::new("snow")` is an associated function, the same qualified-call
  shape as today's `Type::name(...)` construction.
- `docs/callables.md` §7 also writes `User::display_name(user)` and
  `user |> _.display_name()` as ways to name the same callable. Whether
  every method admits the qualified form, and whether a free function can
  be called as `value.free_fn()`, are still open.

This step has to land before `Option` / `Result` / `Report` methods (§5–§7).
It needs grammar and resolver work:

- Parse `value.method(args)` as a call whose callee is a field projection,
  distinct from `value.method` as field access. Argument lists, labels,
  type arguments (`value.map<String>(...)`), and pipelines that end in a
  method (`value |> _.display_name()`) all have to parse.
- Resolve `value.method` by looking up an inherent method on the type of
  `value`, not only a stored field. A name that is a field and not a
  method, used with `()`, should be a clear error; a method used without
  `()` should be a clear error (or a function value, once those exist).
- Record `self` as the receiver, so effects and `throws` of the method
  attach to the call the same way they do for a function.

A likely diagnostic, in the same family as today's
`nv::semantic::unknown_field` and `nv::semantic::not_callable`:

```nieve
function bad(_ user: User) -> String {
    user.unknown()
}

// error[nv::semantic::unknown_method]: no method `unknown` on `User`
```

`impl` blocks for `Option`, `Result`, and `Report` in the following
sections use this form, with `#[compiler::intrinsic(...)]` on bodies the
compiler still has to provide, the same hook `list.get` and `throw`
already use (`crates/nieve_core_lib/nv/src/collections.nv`,
`crates/nieve_core_lib/nv/src/control.nv`).

An alternative, methods written inside the `enum` or `struct` body, is
rejected: those declarations stay data-only. Where `impl` blocks may
appear (same module only, or other modules in the package) and the exact
spelling of `self` remain open.

## 5. Option and Result as plain enums in `nv::outcome`

`Option` and `Result` stay in `nv::outcome` and in the prelude. After §1
they are enums, following `docs/errors.md` §2, and after §4 they have
inherent methods.

**Proposed.**

```nieve
// crates/nieve_core_lib/nv/src/outcome.nv (replacing the primitives)
pub enum Option<T> {
    Some(T),
    None,
}

impl<T> Option<T> {
    #[compiler::intrinsic("option.is_some")]
    pub function is_some(self) -> Bool;

    #[compiler::intrinsic("option.is_none")]
    pub function is_none(self) -> Bool;

    #[compiler::intrinsic("option.unwrap_or")]
    pub function unwrap_or(self, _ default: T) -> T;

    #[compiler::intrinsic("option.or_throw")]
    pub function or_throw<E>(self, _ error: E) -> T throws E;

    #[compiler::intrinsic("option.map")]
    pub function map<U>(
        self,
        _ transform: function(_ value: T) -> U
    ) -> Option<U>;
}

pub enum Result<T, E> {
    Ok(T),
    Err(E),
}

impl<T, E> Result<T, E> {
    #[compiler::intrinsic("result.unwrap_or")]
    pub function unwrap_or(self, _ default: T) -> T;

    #[compiler::intrinsic("result.or_throw")]
    pub function or_throw(self) -> T throws E;

    #[compiler::intrinsic("result.map")]
    pub function map<U>(
        self,
        _ transform: function(_ value: T) -> U
    ) -> Result<U, E>;

    #[compiler::intrinsic("result.map_err")]
    pub function map_err<F>(
        self,
        _ transform: function(_ error: E) -> F
    ) -> Result<T, F>;
}
```

The method bodies are compiler intrinsics for now, until a later stack can
branch on variants. Construction uses the decided shorthand when the type
is known:

```nieve
function some_name() -> Option<String> {
    .Some("snow")
}

function anonymous() -> Option<String> {
    .None
}

function saved(_ document: String) -> Result<String, InvalidConfig> {
    .Ok(document)
}

function rejected() -> Result<String, InvalidConfig> {
    .Err(InvalidConfig(message: "empty document"))
}
```

- `.Some("snow")` is `Option<String>` from the return type.
- `.None` is `Option<String>` from the return type; an unannotated
  `let nickname = .None` is the error in §1.
- Qualified forms remain available: `Option::Some("snow")` when there is
  no expected type.

Use is through the inherent methods, called with method syntax:

```nieve
#![scope::import(nv::op, members: [concat])]

function display_name(_ nickname: Option<String>) -> String {
    nickname.unwrap_or("Anonymous")
}

function has_nickname(_ nickname: Option<String>) -> Bool {
    nickname.is_some()
}

function greeting(_ nickname: Option<String>) -> Option<String> {
    nickname.map(prefix_hello)
}

function prefix_hello(_ name: String) -> String {
    "hello " |> concat(name)
}

function require_name(_ nickname: Option<String>) -> String throws MissingName {
    nickname.or_throw(MissingName())
}

function port_or_throw(_ outcome: Result<Int, InvalidPort>) -> Int throws InvalidPort {
    outcome.or_throw()
}
```

Inferred types and effects:

- `display_name`: `String`. `unwrap_or` takes a `T` and returns `T`.
- `has_nickname`: `Bool`. `is_none()` is the other predicate.
- `greeting`: `Option<String>`. `map` takes
  `function(_ value: T) -> U` and returns `Option<U>`. `prefix_hello` is
  passed as a function value (§2).
- `require_name`: `String throws MissingName`. On `Option`, `or_throw`
  takes the error to raise when the value is `None`.
- `port_or_throw`: `Int throws InvalidPort`. On `Result`, `or_throw()` has
  no extra argument: it throws the `Err` payload. This is the conversion
  `docs/errors.md` §5 describes: a `Result` does not unwrap itself; the
  method puts the error back on the throw channel.
- `prefix_hello` still uses `|>` because `concat` is a free operation
  (`docs/reference/syntax/operations.md`, `nv::op`), not a method.

A pipeline remains valid for composition, including a method stage with
`_`, as in `docs/callables.md` §6–§7, but it is not required:

```nieve
function display_name_piped(_ nickname: Option<String>) -> String {
    nickname |> _.unwrap_or("Anonymous")
}
```

If `map`'s transform throws, those errors propagate through the call, using
an ordinary type parameter for the error (not `effect E`):

```nieve
function parse_optional(_ value: Option<Int>) -> Option<Int> throws InvalidPort {
    value.map(parse_port)
}

// Inferred: Option<Int> throws InvalidPort
```

`docs/errors.md` §2 also mentions named operations such as `is_some` and
defaults as the way to avoid special `?` / Elvis operators. The `T?`
shorthand is explicitly left open there and is not used here.

## 6. `try(action)`

Today a throwing call propagates: `parse_int("42")` has type `Int` and
throws `ParseError`. `docs/errors.md` §5–§6 keep that default and add
`try` to materialize a `Result` instead.

**Proposed.** `try` is an intrinsic in `nv::control`, next to `throw`,
recognized by resolved identity, called with ordinary invocation syntax
(`docs/errors.md` §6, `docs/effects.md` "Intrinsic error handlers"):

```nieve
function parse_int(_ input: String) -> Int throws ParseFailed {
    // provided, or a host function with this contract
    throw(ParseFailed(input: input))
}

function collected(_ input: String) -> Result<Int, ParseFailed> {
    try(parse_int(input))
}

function parsed(_ input: String) -> Int throws ParseFailed {
    parse_int(input)
}
```

- `parsed(input)` is `Int throws ParseFailed`. The enclosing function
  still throws.
- `try(parse_int(input))` is `Result<Int, ParseFailed>`. The enclosing
  function does **not** throw `ParseFailed`: `try` removes those expected
  errors from the caller's `throws` set. The expected type of
  `collected`'s body also lets `try(...)` be written as producing `.Ok`
  or `.Err` internally; callers just see a `Result`.
- The argument is a deferred computation (`deferred T` in
  `docs/signatures.md` §11 and `docs/errors.md` §6). Writing
  `try(parse_int(input))` does not require a new lambda syntax; `try`
  wraps the argument the way the docs describe for intrinsics. The
  expression is not evaluated just by being written, only when `try` runs
  it.

The intrinsic signature in the docs uses effect-set notation that this
stack does not ship to users (`effect E`, `errors_of`, `without_errors`).
The user-visible contract is:

```text
// docs/errors.md §6, docs/effects.md, docs/signatures.md §11
function try<T, effect E>(
    _ action: deferred T effects E,
) -> Result<T, errors_of(E)>
effects without_errors(E);
```

Until `effect E` exists, the same idea reads as: `try` takes a deferred
`T throws E` and returns `Result<T, E>`, leaving any later effects
(suspension, requirements) alone.

Putting the error back, with the `Result` method from §5:

```nieve
function parsed_again(_ input: String) -> Int throws ParseFailed {
    try(parse_int(input)).or_throw()
}
```

- Type: `Int throws ParseFailed`. `try` removed the error; `or_throw`
  restored it. Useful when a caller wants a `Result` in the middle and a
  throw at the end (`docs/errors.md` §5).

A function that `try`s every throwing call becomes infallible:

```nieve
function port_or_zero(_ input: String) -> Int {
    try(parse_int(input)).unwrap_or(0)
}

// Inferred: -> Int  (no throws)
```

`docs/errors.md` §5 also writes `inputs |> map { try(parse_int(it)) }`.
Trailing blocks and lambdas are not in today's grammar
(`docs/reference/syntax/overview.md` lists lambdas as proposed;
`crates/tree-sitter-nieve/grammar.js` has no trailing-block argument).
This stack can start with `try(action)` and a named function, as above.
A trailing `try { ... }` form is sketched in `docs/errors.md` §6 and
`docs/effects.md`; it is an alternative, not required here.

Compound failures (several expected errors from one `try`) are still open
in `docs/errors.md` §6. The snippets use the single-failure case the docs
themselves specify until that policy is decided.

## 7. `Report` and `try_report`

`Report<E>` is the typed occurrence of a thrown `E`: classification plus
context, attachments, and provenance (`docs/errors.md` §8–§9). A function's
public contract can still say `throws InvalidPort`; it need not write
`Report<InvalidPort>`.

**Proposed.** `Report` lives with the other outcome types in `nv::outcome`
(an open placement; see decisions). Helpers such as `attach` and
`change_context` are inherent methods, declared in an `impl` the same way
as §4–§5, which is also how `docs/errors.md` §9 writes them
(`report.change_context(...).attach(...)`). `throw` already has the second
overload from `docs/errors.md` §6 and `docs/effects.md`:

```text
function throw<E>(_ error: E) -> Never throws E;
function throw<E>(_ report: Report<E>) -> Never throws E;
```

Throwing a report preserves its provenance instead of wrapping it again.

```nieve unchecked
function try_report<T, effect E>(
    _ action: deferred T effects E,
) -> Result<T, Report<errors_of(E)>>
effects without_errors(E);
```

User-visible behavior, parallel to `try`:

- `try(read_text(path))` is `Result<String, NotFound>`.
- `try_report(read_text(path))` is `Result<String, Report<NotFound>>`.
- Both strip those expected errors from the enclosing `throws`.

```nieve
impl<E> Report<E> {
    pub function error(self) -> E;

    pub function attach(self, _ value: String) -> Report<E>;

    pub function attach_opaque<T>(self, _ value: T) -> Report<E>;

    pub function change_context<F>(self, _ error: F) -> Report<F>;
}

function as_startup(
    _ report: Report<NotFound>
) -> Report<StartupFailed> {
    report
        .change_context(StartupFailed(message: "unable to start"))
        .attach("During application startup")
}

function start(_ path: Path) -> String throws StartupFailed {
    try_report(read_text(path))
        .map_err(as_startup)
        .or_throw()
}
```

- `start` is `String throws StartupFailed`. The original `NotFound` is in
  the report's history, not in the function's `throws` clause.
- `or_throw()` on `Result<T, Report<E>>` uses `throw(_ report: Report<E>)`,
  so the envelope is what escapes.
- Method chaining is ordinary: each method returns a `Report` or
  `Result`, and the next call is a method on that value.

Constructing a report directly, also from `docs/errors.md` §9:

```nieve
function reject(_ id: String) -> Never throws StartupFailed {
    throw(
        Report(StartupFailed(message: "unknown id")).attach(id)
    )
}
```

`Exit` and `Cause` (`docs/errors.md` §11) remain the host-facing complete
outcome. Ordinary scripts in this stack work with `throws`, `Result`, and
`Report`; they do not inspect `Exit`.

## 8. End-to-end: a config script against a host package

A script reaches only what it imports. A host package is an import that
the host provides; it is not a second namespace (`docs/embedding.md`,
`docs/modules.md`; examples in `examples/host/engine/world.nv` and
`examples/host/scripts/joined.nv`).

Host package `host`, file `files.nv`:

```nieve
#![scope::import(nv::fs, types: [Path])]

pub struct NotFound {
    path: Path,
}

pub struct ParseFailed {
    input: String,
}

pub function read_text(_ path: Path) -> String throws NotFound;

pub function parse_int(_ text: String) -> Int throws ParseFailed;
```

The bodies are omitted; the host implements them. That is current host
package syntax (`examples/host/engine/world.nv`, `docs/embedding.md`).

Loose script `load_config.nv`:

```nieve
#![scope::import(host::files, members: [read_text, parse_int])]
#![scope::import(host::files, types: [NotFound, ParseFailed])]
#![scope::import(nv::fs, types: [Path])]

pub struct InvalidPort {
    value: Int,
}

pub struct StartupFailed {
    message: String,
}

pub struct Config {
    port: Int,
}

function parse_port(_ value: Int) -> Int throws InvalidPort {
    if less_than(value, 0) {
        throw(InvalidPort(value: value))
    } else {
        if less_than(65535, value) {
            throw(InvalidPort(value: value))
        } else {
            value
        }
    }
}

function load_config(_ path: Path) -> Config {
    let text = read_text(path);
    let value = parse_int(text);
    Config(port: parse_port(value))
}

// Inferred (current throws display):
// function load_config(_ path: Path) -> Config
//     throws InvalidPort | NotFound | ParseFailed

function load_or_default(_ path: Path) -> Config {
    try(load_config(path)).unwrap_or(Config(port: 8080))
}

// Inferred: -> Config  (no throws)

function as_startup(
    _ report: Report<InvalidPort>
) -> Report<StartupFailed> {
    report
        .change_context(StartupFailed(message: "invalid configuration"))
        .attach("During application startup")
}

function start(_ path: Path) -> Config throws StartupFailed {
    try_report(load_config(path))
        .map_err(as_startup)
        .or_throw()
}

// start("server.toml"): Config throws StartupFailed
//
// The Report still knows whether the underlying error was NotFound,
// ParseFailed, or InvalidPort. Public throws names only StartupFailed.
```

`as_startup`'s parameter is written with a single error type because
today's `type_name` has no union (`crates/tree-sitter-nieve/grammar.js`).
**Proposed** would let it be
`Report<InvalidPort | NotFound | ParseFailed>`, matching the inferred
throws of `load_config` and the alias style in `docs/errors.md` §3 and
`docs/generics.md`.

If the host package is not loaded, the existing import diagnostic
applies (`crates/nieve_analysis/src/semantic/module.rs`):

```text
error[nv::semantic::import_outside_package]: cannot import `host::files`:
this file is not in a package and no host package named `host` is loaded;
add a `package.nv` to an enclosing directory, or load the host package
that provides `host`
```

Check a script with `nieve check load_config.nv --host path/to/host`
(`docs/embedding.md`).

## Not in this stack

- **Pattern matching, destructuring, and exhaustiveness.** No `match`, no
  `if let`, no variant bindings. `docs/errors.md` uses `match` in several
  examples; those wait for a later stack. `is_some`, `is_none`,
  `unwrap_or`, `or_throw`, and `map` cover the uses this stack needs.
- **`effect E` generics and handlers.** `docs/effects.md` remains the
  direction for effect-polymorphic `map` / `benchmark` / `provide`. This
  stack only needs ordinary type parameters for thrown errors, plus the
  two intrinsics `try` and `try_report`.
- **Attribute elements.** `nv::lang` is still a placeholder
  (`crates/nieve_core_lib/nv/src/lang.nv`, `docs/attributes.md`,
  `docs/modules.md`). Follow-on errors from a broken import stay as they
  are until attributes are declared in Nieve.
- **`T?` shorthand, dedicated `error` declarations, `Exit` / `Cause` as
  a user-level API, lexical or contextual `defer`, and lambdas / trailing
  blocks** are documented around this work but are not required to write
  the snippets above.

## Open syntax decisions

Already decided, and used throughout this document:

- **Variant construction.** Contextual `.Some(x)` / `.None` (and
  `.Filled(7)`, `.Ok(value)`, …) when an expected type is known:
  annotations, arguments, returns, fields, `throw`, `if` branches.
  Qualified `Option::Some(x)` when it is not. From `docs/errors.md` §2
  and `docs/callables.md` §7.
- **Method call syntax.** Inherent methods are called with
  `value.method(args)`. The pipeline `|>` remains for free functions and
  for composition (`value |> _.method(args)`). Method syntax is
  first-class; pipelines are complementary, as in `docs/callables.md`
  §6–§7.
- **Method declaration form.** Methods go in a separate `impl Type { }`
  (or `impl<T> Option<T> { }`) block, as in `docs/callables.md` §7. Enum
  and struct declarations stay strictly for variants, fields, and
  initializers; no methods inside them.

Still open:

1. **Unit variants, qualified form.** The decided shorthand is `.None`
   without parentheses (`docs/errors.md` §2). Is the qualified form
   `Option::None` or `Option::None()`, the latter matching `Invalid()`?
2. **Multi-field payloads.** Positional only (`Range(Int, Int)`), or
   labeled fields like structs (`Range(low: Int, high: Int)`)?
3. **Enum punctuation.** Commas between variants, as in `docs/errors.md`
   §2 and struct fields, or no commas, as in `docs/generics.md`?
4. **Explicit error unions.** Inferred `throws A | B` already displays.
   Do we also allow writing `throws A | B` and
   `type FileError = A | B` in this stack? Today's `throws` clause and
   `type` alias both take a single `type_name`.
5. **Function type spelling.** Prefer the bodyless
   `function(host: String, port: Int = default) -> Connection throws E`
   from `docs/signatures.md` §6, or also a short `(Int) -> String` form
   as in `docs/generics.md`?
6. **Labels and defaults in function types.** Keep labels, and mark
   defaultable slots with `= default`? Should a stored function be
   callable with the same labels as the original declaration?
7. **`try` argument form.** Only `try(action)` with a deferred argument,
   which needs no new call syntax, or also trailing blocks
   `try { ... }` / `try_report { ... }` from `docs/errors.md` §6, which
   need grammar that today's parser does not have?
8. **`deferred T` in user signatures.** Expose it in this stack (so user
   functions can take a deferred action the way `try` does), or keep it
   as an intrinsic-only convention until lambdas land?
9. **`or_throw` on Option.** Keep a separate `or_throw(_ error: E)`
   argument, versus only defining `or_throw()` on `Result`?
10. **Where `Report` is declared.** `nv::outcome` next to `Result`,
    `nv::control` next to `throw` / `try`, or a new `nv` module? Is it
    in the prelude?
11. **Declaration-site variance** (`enum Option<+T>`,
    `enum Result<+T, +E>` in `docs/generics.md`): include it here, or
    leave it for a later types stack?
12. **`self` parameter spelling.** Snippets follow today's operation
    impls and `docs/callables.md` §7, a bare `self` with no type
    written. Alternatives include `self: Self`, and later mutability or
    ownership wrappers, which `docs/callables.md` §7 leaves open.
13. **UFCS.** `docs/callables.md` §7 shows `User::display_name(user)` as
    identifying the same callable as `user.display_name()`, but also
    says whether all methods admit qualified calls remains to be
    specified. Separately: can a free function be called as
    `value.free_fn()`? §8 reserves `.` for the official instance
    interface and prefers not to import foreign methods into that
    resolution.
14. **Where `impl` blocks may live.** Same module as the type only, or
    any module in the package? `docs/callables.md` §7 proposes that the
    defining module owns the official interface, and that multiple
    inherent `impl` blocks may appear across contributing files, as a
    stricter boundary than Rust's owning crate.

## Proposed stack order

1. **Enums:** declarations, variants, inference, and construction, with
   contextual `.Some(x)` / `.None` when the type is known and
   `Option::Some(x)` when it is not.
2. **Function types and function values:** writing a function type,
   passing and storing a named function, carrying `throws` in the type.
3. **Never and `throw`:** inferred and declared `throws`, `throw()` as
   `Never` in expression position.
4. **Method declarations and dot-call resolution:** inherent `impl`
   blocks, `value.method(args)` in the grammar and the resolver. This
   has to precede Option / Result / Report methods. Today's parser only
   has field access (`base.name`) and calls whose callee is a name.
5. **Option and Result as enums,** with inherent methods (`is_some`,
   `is_none`, `unwrap_or`, `or_throw`, `map`, `map_err`), backed by
   compiler intrinsics for now.
6. **`try(action)`:** turning thrown errors into a `Result`, and
   `or_throw` putting them back.
7. **`Report` and `try_report`:** report methods (`attach`,
   `change_context`, …) declared in `impl` and called with method
   syntax.
8. **End-to-end** config-loading script against a host package.
