---
title: Embedding API, Monty style
summary: How Pydantic Monty embeds a Python subset in Rust, what Nieve has today, and a proposed host API with grants, limits and snapshots.
status: research + proposal
order: 30
updated: 2026-12-10
---

> Monty citations are against a shallow clone of
> [github.com/pydantic/monty](https://github.com/pydantic/monty) at `7a37d3d` (Dec 10, 2026,
> 5:05 AM UTC-6), mostly its `docs/` folder. Nieve citations are `origin/main` at `37a81e8`.

## What Nieve has today

The analysis half of embedding exists. `nieve_embed` gives a host an `Engine` with one session per
VM: `register_host`, `load`, `check` and `host_calls` (`docs/embedding.md:67-78@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`). A host package is
ordinary `.nv` modules whose bodyless functions the host implements (`docs/embedding.md:42-57@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
`Snapshot::host_calls` lists every host function a module can reach, counting any mention as a
reach, "so a host can refuse a script before it runs" (`docs/embedding.md:68-73@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`). The crate says it
plainly: "Nothing here runs a script yet" (`crates/nieve_embed/src/lib.rs:7@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).

The docs choose a Monty-inspired runtime boundary as the preferred direction
(`docs/embedding.md:99-145@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/capabilities.md:3@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`):

- runtime native operations are **descriptors**, emitted as **typed requests** when a guest task
  suspends, executed by Rust, and resumed with **encoded responses**;
- native objects, pointers, pools, terminal state and native closures stay **host-owned**;
- three layers stay separate: a semantic registry, an authorization policy per execution and
  operation, and a host dispatcher (`docs/capabilities.md:78-82@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`);
- an illustrative `HostRequest { id, execution, task, scope, requirement, callable, arguments,
  dispatcher, source }` and `HostResponse { Return | Throw | Denied }` (`docs/embedding.md:120-139@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`);
- a suspended execution is not an `Exit`; uncaught failures become `Exit::Failure(Cause)`
  (`docs/embedding.md:141-145@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).

## How Monty does it

Monty is "a secure Python sandbox, written in Rust, for code written by AI" (`README.md`). Two ways
to run it (`docs/quickstart/rust.md:49-55`):

- **`monty` crate, in process.** "Use it when you control the code being run."
- **`monty-pool`, worker subprocesses.** For untrusted code: crash isolation, hard timeouts,
  validated frames from possibly compromised workers (`rust.md:160-182`). Host-side crates depend on
  `monty-types` only, so the interpreter is not even linked into the parent (`rust.md:32-33`).

### Host functions pause the interpreter

"When sandboxed code reads a name it never defined, execution **suspends**. The host resolves the
name, usually by running a real function, and execution **resumes** with the result. The
interpreter never calls out; it stops and waits to be told what happened."
(`docs/host-functions.md:7-9`)

In Rust, `MontyRun::start` returns a `RunProgress` (`rust.md:346-371`,
`crates/monty/src/run_progress.rs:39-51`):

| `RunProgress` | Meaning | Answer |
| --- | --- | --- |
| `FunctionCall` | a host function, or a method on a host object | `resume(value)`, `resume_pending` (future), `abort` |
| `OsCall` | a filesystem, clock, random or import operation | `resume` |
| `NameLookup` | an undefined name, or a lazy host attribute | `resume` |
| `ResolveFutures` | every task is blocked on host futures | settle the named calls |
| `Complete` | finished | none |

Inside the VM, a host call is a frame exit: `FrameExit::ExternalCall { function_name, args,
call_id, name_load_ip, is_async }` (`crates/monty/src/bytecode/vm/mod.rs:187-212`), with
`resume` and `resume_with_exception` re-entering the dispatch loop (`vm/mod.rs:2190`, `:2408`).

### Values and host objects

Values cross as `MontyObject` (`rust.md:41-47`). Host objects cross through explicit policies:
eager attributes, lazy attributes that suspend on each read, and allowed methods; "every policy
defaults to nothing" (`docs/host-objects.md:1-8`, `:118-119`).

### Limits

`ResourceLimits` (`docs/resource-limits.md:47-59`): `max_memory`, `max_feed_duration`,
`max_turn_duration` (time between host round trips), `max_recursion_depth` (default 1000),
`max_suspensions` (default 1000), `max_total_sleep`, `gc_interval`. "Recursion and suspension
limits and garbage collection cannot be disabled." Waiting on host functions does not count
against the time budgets. A host driving the interpreter directly must count suspensions itself
and call `abort` (`rust.md:423-426`). Clock, time zone, sleep and random seed come from an
`OsPolicy` (`rust.md:303-337`).

### Snapshots

Monty can serialize the whole interpreter at a suspension and resume it in another process or on
another machine. "It works because the sandbox holds no operating system resources"
(`docs/snapshots.md:5-6`). Two kinds: a session dump between feeds and a snapshot mid-feed with the
paused call stack (`snapshots.md:8-14`). Only one suspension is live per session
(`snapshots.md:139`). Restoring requires trusted, unmodified bytes (`snapshots.md:16-22`).

## Proposal: a Nieve host API

**Proposal.** Keep the three layers from `docs/capabilities.md:78-82@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9` visible in the API:

1. **Static.** What the program may name. This is today's `Engine` plus compilation.
2. **Per execution.** Grants and limits, given when an execution starts.
3. **Per request.** The driver loop that answers requests.

The structure is deliberately close to Monty's. The left side is adapted from Monty's Rust quick start (`rust.md:351-370`) and generalized into a loop; the answers for `OsCall`, `NameLookup` and `ResolveFutures` are simplified, so check Monty's API docs for exact signatures. The right side is a proposal; none of `compile`, `start`, `Grants`, `Limits` or `Progress` exists yet.

```compare old=monty_host.rs new=nieve_host.rs lang=rust
use monty::{MontyRun, RunProgress};
use monty_types::{CompileOptions, MontyObject, PrintWriter, ResourceTracker};

let code = "data = get_data(3)\ndata * 2";
let runner = MontyRun::new(code.to_owned(), "main.py", vec!["get_data".to_owned()], CompileOptions::default()).unwrap();

let get_data = MontyObject::function("get_data".to_owned(), None);
let mut progress = runner.start(vec![get_data], ResourceTracker::default(), PrintWriter::Stdout).unwrap();

loop {
    progress = match progress {
        RunProgress::FunctionCall(call) => {
            let value = dispatch(&call.function_name, &call.args);
            call.resume(value, PrintWriter::Stdout).unwrap()
        }
        RunProgress::OsCall(call) => call.resume(os_answer(&call), PrintWriter::Stdout).unwrap(),
        RunProgress::NameLookup(lookup) => lookup.resume(None, PrintWriter::Stdout).unwrap(),
        RunProgress::ResolveFutures(pending) => pending.resume(settle(&pending), PrintWriter::Stdout).unwrap(),
        RunProgress::Complete(result) => break result,
    };
}
=====
use nieve_embed::{Engine, HostPackage, Grants, Limits, Progress, HostResponse};

let mut engine = Engine::new();
engine.register_host(HostPackage::new("app").module("data", DATA_NV))?;
let program = engine.compile("main.nv", SOURCE)?;      // check + lower; fails with diagnostics
let reach = program.host_calls();                      // preflight, exists today as Engine::host_calls

let grants = Grants::new().allow("app::data::get_data");
let limits = Limits { instructions: Some(1_000_000), memory: Some(64 << 20), depth: 256, suspensions: 1000 };
let mut progress = program.start("main", vec![Value::Int(3)], grants, limits)?;

loop {
    progress = match progress {
        Progress::HostCall(call) => {
            let response = dispatch(call.callable(), call.arguments()); // HostResponse::Return / Throw / Denied
            call.resume(response)?
        }
        Progress::Budget(paused) => paused.resume(Limits::more())?,  // fuel ran out; resumable
        Progress::Pending(tasks) => tasks.resume(settle(&tasks))?,   // every task waits on the host
        Progress::Done(exit) => break exit,                          // Exit::Success(value) or Exit::Failure(cause)
    };
}
```

What differs from Monty, and why:

- **Host functions are declared, not discovered.** Monty resolves undefined names at run time.
  Nieve already checks scripts against `.nv` host packages, so the set of callable host functions
  is known before the run and the request carries a stable callable identity, not a name string.
- **Grants are separate from declarations.** A program can name `app::data::get_data` and still be
  denied at run time (`docs/capabilities.md:68-76@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`). `Denied` is a first-class response.
- **Typed errors cross as data.** `HostResponse::Throw` carries an encoded report checked against
  the callable's `throws` clause (`docs/embedding.md:141-145@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
- **A budget pause is resumable.** Monty's time limits raise `TimeoutError`. Because FuseVM has no
  interrupt, Nieve would insert fuel checks, and a fuel check can park like a host call, so the host
  decides whether to continue.

### Registering host functions

**Proposal.** One registration feeds both analysis and dispatch, but the two halves stay apart:

```rust title=register.rs
// Semantic half: what the analyzer sees. Exists today.
engine.register_host(HostPackage::new("app").module("db", r#"
    pub struct User { id: Int, name: String }
    pub requirement replica_database: Database;
    pub function find_user(_ id: Int) -> Option<User> effects suspend throws DatabaseError;
"#))?;

// Dispatch half: what runs when a request arrives. Proposed.
let dispatcher = Dispatcher::new()
    .on("app::db::find_user", |req: Request<(i64,)>| async move {
        let pool = req.scope().resource::<PgPool>()?;   // host-owned, never enters the VM
        find_user(&pool, req.args().0).await.map_err(Report::from)
    });
```

The analyzer never runs the closure. The VM never sees the pool. Arguments and results are decoded
and validated against the declared types on both sides.

### Values that cross

Ordinary encoded values only (`docs/capabilities.md:28-36@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`): `Int`, `Float`, `Bool`, `String`,
`Bytes`, collections, structs by declaration identity plus fields, enums by variant identity plus
payload, `Option` and `Result`. No native pointers, closures or handles. If a host needs to hand out
something addressable, the docs suggest exploring "a deliberate opaque, scoped resource protocol"
that must not become arbitrary object injection (`docs/capabilities.md:33-35@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`). Monty's `Obj`-like
host object policies are one model for that.

### Limits

| Limit | Monty | FuseVM 0.26.7 | Proposal for Nieve |
| --- | --- | --- | --- |
| Instructions or time | feed and turn durations, wall or CPU | none | compiler-inserted fuel checks that park |
| Memory | counted allocator | none | count in Nieve-owned heap and builtins first; a counting global allocator later |
| Recursion | `max_recursion_depth` | `frames.len()` visible | check at function entry |
| Host interactions | `max_suspensions` | n/a | count in the driver; also cap outstanding requests (`docs/capabilities.md:100-102@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`) |
| Crash isolation | subprocess pool | n/a | later: run the VM in a worker process |

### Snapshots

**Proposal.** Snapshots only at a suspension point, never mid-instruction. Contents: program
identity (hash of the compiled chunk and host API version), the VM state FuseVM already exposes
(stack, frames, globals, ip), the Nieve-owned heap, pending request ids, and budgets spent.
Restoring follows the rules `docs/embedding.md:192-194@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9` already sets: compatible program and ABI,
authority revalidated, explicit resource policy. Because host resources never enter guest memory,
the same argument Monty makes (`snapshots.md:5-6`) holds for Nieve.

## Unknowns

- Whether the first runtime should support multiple outstanding requests (the docs want them,
  `docs/embedding.md:147-156@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`) or start with one live suspension like Monty (`snapshots.md:139`).
- Whether the embedding API should be async-first. The docs say "no mandatory Tokio runtime"
  (`docs/embedding.md:156@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`); Monty's pool is Tokio-based but its in-process API is synchronous.
- How denial is classified: typed error, defect or policy failure (`docs/capabilities.md:75-76@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
