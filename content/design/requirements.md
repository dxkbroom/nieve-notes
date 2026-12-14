---
title: Requirements
summary: Proposal to introduce named contextual requirements into Nieve now, mandatory only. The requirement declaration, inferred and explicit requires clauses, provide and the scope helpers, the task and resource scope requirements, host requirements and grants, effects and function types, tooling, compile time, what the grammar and checker lack today, a PR stack, and a short later section for optional use.
status: proposal
order: 15
updated: 2026-12-10
nieve_revision: 142b3ebca2e54b2827160b8b178a14605a98069b
---

> **Status.** A proposal, pending review. It turns the preferred direction in
> `docs/requirements.md`, `docs/context.md` and `docs/effects.md` (Nieve `origin/main` at
> `142b3eb`) into a first implementable slice. [Async](/notes/async-concurrency) already assumes
> that `spawn` needs a `task_scope` requirement, and
> [Host operations](/notes/host-operations) and [nieve run](/notes/nieve-run) assume that grants
> are checked per requirement. This note is what those need. Names follow Q2 option B (`task_scope`, `tasks`,
> `spawn`); the docs still say `coroutine_scope` and `launch`/`async`, see [Names](#names).
> **Requirements are mandatory-only in this slice.** Optional use is parked in
> [Later](#later-optional-consumption-not-proposed-now).

## Where the repo is today

| Piece | State on `origin/main` |
| --- | --- |
| `docs/requirements.md` | Preferred direction: `pub requirement logger: Logger;`, access as `logger()`, inferred `requires` lines, `optional trace_span` (parked, see Later), `coroutine_scope` in `nv::concurrent` and `resource_scope` in `nv::resource`. Marked "not a finalized grammar or implementation". |
| `docs/context.md` | `Context<R>` values keyed by requirement identity, `provide(context) { }` as a compiler-recognized callable, `satisfy(E, R)`. |
| `docs/effects.md` | `effect E` binders on callbacks; `satisfy`, `errors_of`, `without_errors`; `complete_scope(E, resource_scope)` as a sketch for pending effects. |
| `docs/capabilities.md` | `#[requires(_ capability: String)]` in `nv::lang::capability`: stored, not enforced, "a placeholder until the requirement syntax above settles". |
| Grammar (`crates/tree-sitter-nieve/grammar.js`) | No `requirement` declaration and no `requires` clause. The effect clause is `throws T` or `effects (suspend [throws T] \| op(x) \| projection)`. Precedents for a new declaration kind exist: `operation name;` and `diagnostic name;`. |
| Bundled library | `nv::control::provide<C, T, effect E>(_ context: C, _ action: function() -> T effects E) -> T effects E` is a lang item (`#[compiler::lang("provide")]`, intrinsic `context.provide`), with an untyped context and no discharge. No `coroutine_scope`, `launch` or `using` declarations. |
| Checker | Infers `suspend` and `throws`, including effect-polymorphic callbacks. Nothing tracks requirements. Attribute parameters resolve `ModuleRef`, `TypeRef`, `CallableRef`, `ParamRef` and `LintRef`; there is no `RequirementRef`. |

## The short version

- **A requirement is a declaration**: `pub requirement logger: Logger;`. Its identity is the
  declaration, not its type, so two `Database` requirements stay distinct.
- **Use it by calling it**: `logger()` returns the provided value, or the program doesn't check
  until someone provides it.
- **`requires` is inferred**, like `throws`. Writing it is optional, and a written clause is an upper
  bound the body must fit, which is how public APIs pin it.
- **Providers discharge requirements**: `provide(logger, SilentLogger()) { … }`, and the scope
  helpers `tasks { }` and `resource_scope { }` provide their scope requirements to
  their body.
- **Unsatisfied requirements surface at roots**: an entry point, an explicit contract, or a host
  boundary. Inner functions never fail to check because of one; they just carry it.
- **Host requirements carry authority**: a host package declares `filesystem`, the host supplies
  it, and grants are attached to that identity.

## Declaring a requirement

```nieve title=app/src/requirements.nv
#[meta::doc(#:md("Where log lines go."))]
pub requirement logger: Logger;

pub requirement primary_database: Database;
pub requirement replica_database: Database;
```

Grammar, beside `operation` and `diagnostic`:

```text title=grammar.js
requirement_declaration: $ => seq(repeat($.annotation), optional(field('visibility', 'pub')),
  'requirement', field('name', $._identifier), ':', field('type', $.type_name), ';'),
```

- `requirement` becomes a declaration keyword, not a reserved word everywhere: like `operation`
  and `diagnostic` it is only special at the start of an item, so existing identifiers named
  `requirement` keep working.
- Annotations: `#[meta::doc]`; `#[requirement::phase(.Runtime)]` (the default), `.Compile` or
  `.Both`; `#[requirement::host]` for requirements only a host can supply (below).
- No value, no default. A default is a provider, and providers are separate (`docs/context.md`).

## Importing and using one

```nieve title=app/src/users.nv
#![scope::import(requirements, requirements: [replica_database, logger])]

pub function find_user(_ id: Int) -> Option<User> {
    let db = replica_database();
    logger().info("looking up a user");
    db.find_user(id)
}

// Inferred:
// function find_user(_ id: Int) -> Option<User>
// effects suspend throws DatabaseError
// requires replica_database, logger;
```

- `requirements:` is a new `scope::import` selector beside `types:` and `members:`. Importing makes
  the identity visible; it supplies nothing and grants nothing.
- `replica_database()` is a lookup, not a constructor: the checker types it as `Database` and
  records the use. It has no other effect.
- Bare `replica_database` (no call) is a **requirement reference**, accepted only where a
  parameter asks for one (`provide`, `Context.add`), the same way `LintRef` and
  `TypeRef` work for attributes today. It is never a runtime value.

## The requires clause

```text title=grammar.js
requires_clause: $ => seq('requires', commaList1($.required)),
required: $ => seq(
  field('name', choice($._identifier, $.qualified_name)),
  optional(seq('(', field('pending', $.effect_specification), ')')),
),
```

The clause goes after the effect clause in function, method, trait method and function type
signatures:

```nieve title=contracts.nv unchecked
// Inferred only (most code):
function log_line(_ text: String) { logger().info(text) }

// Explicit upper bound: the body may need less, never more.
pub function load_profile(_ id: Int) -> Profile
effects suspend throws DatabaseError
requires replica_database, logger {
    to_profile(find_user(id))
}

// Spawns into the caller's scope: the pending effects of the child go with the requirement.
function start_watch(_ dir: Path) -> Task<Unit, WatchError | IndexError>
requires task_scope(suspend throws WatchError | IndexError), filesystem {
    spawn { watch(dir).each { reindex($0) } }
}
```

- **Inferred by default.** Requirements are the union over direct lookups and the callees'
  contracts, deduplicated by identity. Recursive groups
  are solved as one strongly connected component, as `throws` inference already is.
- **Explicit means "at most".** A written clause must cover the inferred set
  (`nv::requirement::not_in_contract` otherwise). It does not add requirements the body doesn't
  use; `nv::requirement::unused_in_contract` is a lint for that.
- **Public APIs.** An inferred clause on a `pub` function changes when its body changes. A lint,
  `nv::lint::public_requires_explicit`, off by default, asks for explicit clauses on exported
  functions for packages that want stable contracts.
- **Pending effects ride on the scope requirement.** `task_scope(suspend throws E)` is
  `docs/effects.md`'s `complete_scope(E, coroutine_scope)` with a syntax and the new name: the child's effects are
  obligations of whichever scope provides `task_scope`. `resource_scope(throws CloseError)`
  does the same for finalizers registered with `using`.

## Providing requirements

```nieve title=providers.nv unchecked
function run_quietly() {
    provide(logger, SilentLogger()) {
        process_orders();
    };
}

// Inferred, if process_orders requires config, logger:
// function run_quietly() -> Unit
// requires config;
```

**`provide` with one binding first.** The bundled `provide` is already a lang item
(`nv::control::provide<C, T, effect E>`). The first slice adds an overload that takes a
requirement reference and a value, which needs no `Context<R>` type:

```nieve title=nv/src/control.nv unchecked
#[compiler::lang("provide_one")]
#[compiler::intrinsic("context.provide_one")]
#[contract::calls_in_place(action, count: .ExactlyOnce)]
pub function provide<V, T, effect E>(
    _ requirement: RequirementRef<V>,
    _ value: V,
    _ action: function() -> T effects E,
) -> T effects satisfy(E, requirement);
```

- `RequirementRef<V>` is a semantic reference whose `V` is the requirement's declared type, so
  `provide(logger, 3)` is a type error at the argument.
- `satisfy(E, requirement)` removes that one identity from the callback's requirements and keeps
  everything else (suspend, errors, other requirements, pending obligations).
- The overlay lasts through suspension and is restored on return, error and cancellation.
- `Context<R>`, `Context().add(…)` and `provide(context) { }` (`docs/context.md`) come later and
  reuse the same discharge rule over a set.

**Scope helpers provide their scope.**

```nieve title=nv/src/concurrent.nv
pub requirement task_scope: TaskScope;

#[compiler::lang("tasks")]
pub function tasks<T, effect E>(_ body: function() -> T effects E) -> T
effects satisfy(E, task_scope);

#[compiler::lang("supervised")]
pub function supervised<T, effect E>(_ body: function() -> T effects E) -> T
effects satisfy(E, task_scope);

pub function spawn<T, effect E>(_ body: function() -> T effects E) -> Task<T, E>
requires task_scope(E);
```

```nieve title=nv/src/resource.nv unchecked
pub requirement resource_scope: ResourceScope;

#[compiler::lang("resource_scope")]
pub function resource_scope<T, effect E>(_ body: function() -> T effects E) -> T
effects satisfy(E, resource_scope);

pub function using<R, effect C>(_ resource: R, close: function(R) -> Unit effects C) -> R
requires resource_scope(C);
```

- `satisfy(E, task_scope)` also moves the pending effects carried by `task_scope(…)`
  into the helper call's own effects, which is where the checker reports a child's errors
  ([Async](/notes/async-concurrency#scopes-and-tasks)).
- `spawn`'s `task_scope(E)` records the child's effects as pending, not immediate: `spawn` itself
  does not throw what its body throws.
- **`defer` stays lexical.** The `defer` statement already runs at block exit and needs no
  requirement. `docs/requirements.md` lists "defer" among the consumers of `resource_scope`;
  that reading only fits a scope-registered finalizer, which is `using` (or a future
  `on_scope_exit`), not the existing statement.
- **Roots.** `nieve run` starts `main` inside a root `tasks` scope and `resource_scope`, so
  scripts can spawn and use resources without ceremony.

## Host requirements and grants

```nieve title=host/sys/fs.nv
#[requirement::host]
pub requirement filesystem: FileSystem;

pub type FileSystem;

impl FileSystem {
    function read_text(self, _ path: Path) -> String effects suspend throws FsError;
    function write_text(self, _ path: Path, _ text: String) -> Unit effects suspend throws FsError;
}

// Convenience free functions keep scripts short; they require filesystem like any caller would.
pub function read_text(_ path: Path) -> String effects suspend throws FsError requires filesystem {
    filesystem().read_text(path)
}
```

- **`#[requirement::host]`** means no guest code can `provide` it (`nv::requirement::host_only`).
  Only the host supplies it, at `start`.
- **Preflight is the requires set.** An entry point's inferred `requires` set is the list of host
  requirements it needs. `program.start(entry, args, grants, limits)` fails before running when
  the host doesn't supply one (exit 69 under `nieve run`), which replaces "operations reached" in
  [nieve run](/notes/nieve-run#grants-for-scripts) with something the checker already computed.
- **Grants attach to requirement identity.** `--allow-read=.` is a grant on `filesystem`
  restricted to reads under `.`; the host still checks each request (D3, D9). A script's
  `#![run::grants(read: [..])]` is compared with its inferred `requires`: a requirement reached
  but not covered by a declared grant is `nv::requirement::undeclared_grant`.
- **Replaces `#[requires(String)]`.** The placeholder attribute in `nv::lang::capability` gets
  `#[meta::deprecated]` pointing at the clause, then goes away.

## Effects and function types

Requirements live in the same effect set as `suspend` and `throws`, as `docs/context.md`'s
`satisfy(E, R)` already assumes:

- **`effects E` binders carry requirements.** `try { }` keeps them (`without_errors` removes
  errors only), `provide` and the scope helpers subtract them, and a higher-order function
  propagates them without new syntax.
- **Function types can name them**: `function() -> T requires logger` and
  `function() -> T effects suspend requires logger`. A value of the first type can be passed
  where `function() -> T effects E` is expected (`E` binds to `requires logger`).
- **A lambda's requirements are latent**: they are part of its function type, and whoever
  invokes it needs them at that point. A `spawn { … }` body is invoked by the child task, which
  inherits the spawner's environment at spawn time, so `spawn`'s call site is where they are
  checked.
- **Capturing the value instead**: `let log = logger();` outside a lambda captures the value; the
  lambda then needs nothing.
- **Trait methods** may declare a `requires` ceiling, and implementations must stay within it, the
  same as effect ceilings. Associated effects (`effect Next = suspend;`) may include `requires`.
- **Open:** whether a stored callback (a struct field of function type) may carry requirements at all. The
  proposal starts strict: a field's function type must have no requirements unless written.

## Compile time and run time

- **Compile-time evaluation sees no runtime requirements.** Constants, attribute bodies, literal
  bodies and parameter defaults evaluated at compile time run with an empty runtime environment;
  using a `.Runtime` requirement there is `nv::requirement::runtime_in_comptime`.
- **Compile-time requirements** (`.Compile`) are supplied by the checker session. Loaders and
  searchers (`docs/code_objects.md`) are the first users: `Session::set_resource` already plays
  that role.
- **Parameter defaults that run at a call** add their requirements to the caller, not the callee,
  since they run in the caller's environment.
- **Runtime representation**: each task has an environment of slots indexed by requirement id;
  `provide` saves and restores one slot, lookups are a load, and a child task shares its parent's
  environment copy-on-write. No `Context` allocation per call (`docs/requirements.md`).

## Tooling

- **Hover and `nieve lsp declaration`** print the inferred `requires` line beside the inferred
  `throws`, with provenance on request: `logger ← log_line ← find_user`.
- **Inlay hints** after a `provide` or scope helper show what it discharges.
- **Diagnostics**, all in a new `nv::lang::diagnostics::requirement` module:

| Code | Level | When |
| --- | --- | --- |
| `nv::requirement::unsatisfied` | error | an entry point, an explicit contract or a host start needs a requirement nobody provides |
| `nv::requirement::not_in_contract` | error | the body needs more than the written clause |
| `nv::requirement::provider_type` | error | `provide(r, value)` with a value of the wrong type |
| `nv::requirement::host_only` | error | guest code provides a `#[requirement::host]` requirement |
| `nv::requirement::runtime_in_comptime` | error | a runtime requirement used in compile-time evaluation |
| `nv::requirement::unused_in_contract` | warn | a written requirement the body never needs |
| `nv::requirement::unused_provide` | warn | a `provide` whose body never looks the requirement up |
| `nv::requirement::undeclared_grant` | warn | a script reaches a host requirement its `run::grants` doesn't declare |

- **Code actions**: add the inferred clause to a contract; wrap a `spawn` in
  `tasks { }`; import a requirement by name.
- **`nieve docs requirement`**: a reference topic, as for the other declaration kinds.

## What is missing, concretely

1. Grammar: the `requirement` declaration, the `requires` clause (with a pending
   payload) in function, method, trait method and function type signatures, and highlight queries.
2. Item tree and scope: a requirement item kind, the `requirements:` import selector,
   `RequirementRef<V>` as a parameter kind.
3. Checker: lookups typed by the declaration; requirement sets in the effect representation;
   inference with SCCs; `satisfy` in the effect algebra; contract coverage; root checks.
4. Library: `nv::concurrent` and `nv::resource` with the scope requirements and helpers;
   `provide`'s one-binding overload; deprecating `#[requires(String)]`.
5. Tooling: hover, declaration output, inlay hints, diagnostics docs, code actions.

## PR stack

Each PR keeps `nieve check` green and adds its own examples under `examples/requirements/`.

| PR | Branch | Scope |
| --- | --- | --- |
| 1 | `req/01-syntax` | Grammar for `requirement` declarations and `requires` clauses; AST; highlight queries for Neovim and the editor example; parse-only tests. |
| 2 | `req/02-declarations` | Requirement items, `requirements:` import selector, `RequirementRef<V>` parameters, go to definition and references; `nv::requirement::*` diagnostic declarations. |
| 3 | `req/03-inference` | `name()` lookups; requirement sets in effects; SCC inference; explicit clause coverage; hover and `nieve lsp declaration` show `requires`. |
| 4 | `req/04-provide` | `provide(requirement, value) { }` with `satisfy`; `unused_provide`; effect-polymorphic callbacks carry requirements; function type syntax. |
| 5 | `req/05-scopes` | `nv::concurrent` and `nv::resource`: scope requirements, `tasks`/`supervised`/`resource_scope` helpers, `spawn`, `using` as bodyless intrinsics; pending payloads `task_scope(E)`. |
| 6 | `req/06-roots` | Root checks: `nieve check` reports `unsatisfied` at entry points and contracts; host packages declare `#[requirement::host]` requirements; `--host` descriptors list them; `host_only`. |
| 7 | `req/07-comptime` | Phase annotations, `runtime_in_comptime`, compile-time requirements for loaders. |
| 8 | `req/08-docs` | Reference topic, `docs/requirements.md`, `context.md`, `effects.md` and `capabilities.md` updated to the implemented subset; deprecate `#[requires(String)]`. |

`Context<R>` values, multi-binding `provide(context)` and `merge` come after, as their own stack.

## Names

Q2 is decided (option B, [Open questions](/notes/open-questions#q2-names-for-the-concurrency-api)). This note
uses the chosen names; the Nieve docs still use the Kotlin ones until they are updated:

| Docs name | Name used here |
| --- | --- |
| `requirement coroutine_scope: CoroutineScope` | `requirement task_scope: TaskScope` |
| `coroutine_scope { }` | `tasks { }` |
| `supervisor_scope { }` | `supervised { }` |
| `launch { }` / `async { }` | `spawn { }` |
| `Job` / `Deferred<T, E>` | `Task<T, E>` |

`resource_scope` keeps its name. A bare `scope` is avoided on purpose: `scope` is already the
`nv::lang::scope` namespace of `scope::import`, and `docs/requirements.md` asks for no public bare
scope requirement. The `req/05-scopes` PR also updates the docs to these names.

## Later: optional consumption (not proposed now)

`docs/requirements.md` has an "Optional consumption" section: `requires logger, optional trace_span`
in a contract and `optional(trace_span)` returning `Option<Span>` in a body, so a function can use
a requirement when one is provided and carry on when it isn't. An earlier draft of this note put it
in the first slice. **It is not part of this proposal**, for these reasons:

- **It is not needed by anything in the first slice.** The scope requirements, `provide`, host
  requirements and grants are all mandatory. The one motivating example in the docs is tracing, and
  the docs themselves call tracing provisional and say it is not a reason to introduce a public bare
  scope.
- **It spends grammar and checker budget early.** It needs an `optional` marker in the
  `requires` clause, a second kind of use in inference ("a mandatory use dominates an optional
  one"), a rule for explicit contracts, and open questions about function-type subtyping and the
  spelling of the lookup. The docs list the lookup spelling as open (`optional(r)`, `Context::current`
  or `get_optional`).
- **A default provider covers the common case.** A function that works with or without a span can
  require `trace_span` and let the root provide a no-op span, which keeps every use mandatory and
  checkable.
- **It can be added without breaking anything.** A `requires` clause that never mentions
  `optional` stays valid, and `optional` only widens what a contract may say.

If a real use appears, the design to revisit is the docs' own: a consumer chooses whether absence
is valid, a missing binding yields `None`, and a provided but unauthorized binding is never treated
as absent.
