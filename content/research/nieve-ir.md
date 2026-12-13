---
title: Nieve IR
summary: What the architecture already says about the IR, what exists today, and a proposed lowering from checked bodies to FuseVM chunks.
status: research + proposal
order: 10
updated: 2026-12-10
---

> **Reading guide.** Statements with a citation are what a source says. Paragraphs marked
> **Proposal** are my suggestions for discussion, not decisions. Repo citations are against
> `origin/main` at `37a81e8` (Dec 10, 2026, 4:13 AM UTC-6).

## What the architecture already says

The pipeline in the architecture doc puts an IR between the compiler and FuseVM
(`docs/architecture.md:21-35`):

```text title=architecture.md
Source / external resources / host descriptors
                 |
       Rust frontend and resolver
                 |
          Semantic database
        /        |         \
   Analyzer    Compiler    Documentation / LSP / lint
                 |
             Nieve IR
                 |
         FuseVM instructions
                 |
          Runtime / host
```

What that doc treats as settled and what it leaves open:

| Topic | Status in the docs | Source |
| --- | --- | --- |
| FuseVM is the execution foundation; reuse its instructions rather than build an independent VM | Design baseline | `architecture.md:10-11` |
| Compile-time and runtime have distinct capability environments | Requirement ("must") | `architecture.md:41-44` |
| Reusing FuseVM for compile-time evaluation | "Preferred implementation direction, not yet a verified integration contract" | `architecture.md:42-43`, `comptime.md:124-125` |
| General runtime lowering and execution | "Still planned" | `architecture.md:48-50` |
| Host calls suspend the guest and emit typed requests | "Desired integration contract, not a verified FuseVM feature set" | `architecture.md:127-131` |
| Representation of effects in IR/ABI | Open | `effects.md:151-152` |
| Runtime representation and execution of compile-time features | "Deliberately deferred" | `comptime.md:131-132` |
| Memory management, runtime ownership | Open | `embedding.md:94-97` |

The semantic database already records per-callable effect sets: typed expected errors, named
requirements and suspension, plus optional dependencies and pending managed-lifetime effects
(`architecture.md:112-118`). Whatever the IR is, it has to carry those, because the runtime
boundary depends on them.

## What exists today: the compile-time evaluator IR

The only IR in the codebase is the compile-time evaluator's, in
`crates/nieve_analysis/src/eval/mod.rs`. It is a typed **tree** (not a CFG) that the evaluator
walks directly:

- Expressions (`eval/mod.rs:33-71`): `Value`, `Local`, `Block`, `If`, `Match`,
  `Invoke(Intrinsic, …)`, `Reflect`, `Literal`, `Attribute`, `Call { target: BodyKey, … }`,
  `List`, `Map`, `Variant`, `Record`, `Field`.
- Statements (`eval/mod.rs:97-100`): `Bind`, `Assign`, `Evaluate`, `For`.
- Failures (`eval/mod.rs:111-125`) include `FuelLimit`, `DepthLimit`, `ValueLimit`, `Overflow`,
  `DivideByZero` and `Thrown`.
- Budgets: `FUEL_LIMIT = 10_000`, `DEPTH_LIMIT = 128` (`eval/mod.rs:28-29`).
- The module doc says it evaluates "without a session, host, or runtime environment"
  (`eval/mod.rs:1`), and `docs/comptime.md:74` says "the evaluator has no host callbacks or
  suspension". Helper parameters must be immutable (`comptime.md:72-74`), which is what the
  write-back decision in the strings batch changes.

The earlier architecture review in the planning folder made three points that still apply:
there is no IR crate (`architecture-review.md:56`), a typed HIR would be "the natural Nieve IR the
docs mention" (`:89`), and Kotlin-style coroutines need "an explicit suspension point per call to
a suspend function, or a CPS-able control flow" in the IR (`:111`).

## What the IR has to represent

These requirements come straight from the docs:

- **Resolved identities.** Overloads, named operations and imports are resolved by declaration
  identity, not spelling (`architecture.md:92-97`, `requirements.md` "declaration identity").
- **Effects per call site.** `throws`, `suspend` and `requires` ceilings and inferred sets
  (`effects.md:7-13`). Argument effects and invocation effects are tracked separately
  (`effects.md:35-38`).
- **Typed errors without exceptions in the surface language.** `throw`, `try` and `try_report` are
  compiler-recognized callables (`architecture.md:122-124`, `effects.md:71-89`).
- **Writable places.** `var` parameters take a place with `&` and need exclusive access;
  collection storage has value semantics with copy-on-write (`bindings.md:260-263`).
- **Managed lifetimes.** `resource_scope` and `task_scope` over a runtime lifetime tree;
  `defer`, `using` and `spawn` are library code over trusted runtime primitives
  (`architecture.md:120-125`, `resources.md:7-15`, `resources.md:194-210`).
- **Requirements and host calls.** A requirement read need not suspend; a host-backed operation
  suspends and becomes a typed request carrying execution, task, scope, requirement, callable,
  arguments and source span (`capabilities.md:21-26`, `embedding.md:120-139`).

## Proposal: three lowering stages

**Proposal.** Keep the semantic database as the source of truth and add two owned, serializable
stages after it.

### Stage 1: checked bodies to HIR

Input: the cached `infer_body` result per function (`architecture.md:64-82`). Output: a typed tree
where everything implicit is explicit:

- every call names a declaration identity, with default arguments filled in and labels gone;
- pipelines are desugared (`$$` becomes one temporary, as `value_flow.md` specifies);
- trailing lambdas, partial application and composition become ordinary closures;
- each call carries its resolved effect set and a source span;
- generic calls keep their type arguments (whether to monomorphize is decided at stage 2).

This stage is also the natural replacement for the `calls`/`locals` side tables the review
mentions.

### Stage 2: HIR to Nieve IR

A control-flow graph of basic blocks over typed locals. It makes control explicit:

- `match` becomes a switch on an enum tag plus field loads;
- each call to a callable whose effects include `suspend` is a **suspension point**: the block
  ends there, so a continuation is always "resume at the next block with this value";
- a throwing call has a **normal edge and an error edge**, so typed errors never need VM-level
  unwinding;
- `var` arguments lower to **copy-in/copy-out**: the callee returns the final value of each
  writable parameter as an extra result and the caller stores it back. This is the same
  write-back rule decided for the compile-time evaluator, and exclusive access
  (`bindings.md:260`) is what makes it equivalent to mutation in place;
- scope open/close, finalizer registration and host requests are explicit instructions, not
  library calls the backend has to recognize.

```text title=find_user.nir
// Source (docs/embedding.md:110-118):
//   function find_user(_ id: Int) -> Option<User> { replica_database().find_user(id) }
// Inferred: suspend, throws DatabaseError, requires replica_database

fn find_user(id: Int) -> Option<User>
    effects suspend throws DatabaseError requires replica_database
bb0:
    %db = requirement replica_database             // context read, no suspension
    %r  = host_call Database.find_user(%db, id)    // suspension point #0
          -> ok bb1, err bb2
bb1(%r: Option<User>):
    return %r
bb2(%e: DatabaseError):
    throw %e                                       // error edge to the caller
```

### Stage 3: Nieve IR to FuseVM chunks

Locals map to frame slots, calls to `Call(name, argc)`, structs and enums to arrays, and Nieve-only
operations to an `Extended` ID block Nieve reserves. Host calls become a parking extension op.
The details and the gaps are on the [FuseVM page](/notes/fusevm).

```text title=find_user.fusevm
; illustrative, not generated output
GetSlot 0                          ; id
ExtendedWide NV_REQUIREMENT, 3     ; push requirement handle #3 (replica_database)
Swap
ExtendedWide NV_HOST_CALL, 17      ; pop 2 args, stash HostRequest #17, request_halt()
; ---- VM::run returns Halted; the driver pushes the response [tag, payload]
;      and calls clear_halt(); run() continues here ----
Dup
ExtendedWide NV_IS_ERR, 0
JumpIfTrue err
ExtendedWide NV_UNWRAP_OK, 0
ReturnValue
err:
ExtendedWide NV_PROPAGATE_ERR, 0   ; return the error value to the caller's error edge
```

### Generics: monomorphize or not

FuseVM values carry their own tags (`fusevm src/value.rs:26-71`), so one compiled body can run
for every type argument as long as trait methods are passed as values (dictionary passing).
Monomorphization produces faster, more specialized code and lets fused instructions kick in, at
the cost of code size and compile time. **Proposal:** dictionary passing first, because it keeps
the chunk small and keeps compile-time evaluation simple; monomorphize hot numeric code later.

## The same IR for compile time

**Proposal.** Once stage 2 exists, the compile-time evaluator can run Nieve IR instead of its own
tree. It would be a FuseVM instance with no host-call handler installed, so any host-call op is a
compile error, which matches "the evaluator has no host callbacks or suspension"
(`comptime.md:74`). The existing fuel and depth limits become instruction and frame limits. This is
the integration the docs call a preferred direction (`architecture.md:42-43`) and it removes the
need for a second implementation of interpolation in constants.

## Unknowns

- Whether the IR should be persisted (for caching or AOT) or only built in memory. The docs say
  nothing.
- How the effect algebra (`satisfy`, `errors_of`, `without_errors`, `complete_scope`) shows up
  at run time. Most of it should erase after checking, but pending finalization effects need
  runtime scope bookkeeping (`effects.md:100-108`).
- Whether closures capture by value only. Capture rules for `var` are partly specified ("only be
  captured by a lambda called in place", `bindings.md:261-262`).
