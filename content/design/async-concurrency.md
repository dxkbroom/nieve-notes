---
title: Async, tasks and channels
summary: Proposal for Nieve's concurrency story. Direct-style suspend calls, structured scopes with tasks, supervised and spawn, uncatchable cancellation, typed channels with select, cold flows, and how a single-threaded guest scheduler runs it on FuseVM.
status: proposal
order: 10
updated: 2026-12-10
---

> **Status.** A proposal, pending review. It builds on what the Nieve docs already say (calls use
> ordinary syntax even when the callee can suspend, `docs/effects.md`; a managed lifetime tree
> underlies `resource_scope` and the task scope, `docs/architecture.md:120-125`; cooperative
> single-threaded guest first, `docs/embedding.md:147-156`) and on luastd, which already
> implements the same Kotlin model for Lua and tests it against 892 ported kotlinx.coroutines
> cases ([luastd](/notes/luastd)). The names are decided (Q2, option B): `tasks { }`, `supervised { }`,
> `spawn { }`, `Task<T, E>` and the requirement `task_scope`; luastd keeps Kotlin's names and the
> [mapping table](#mapping-to-luastd) translates.

## The short version

- **No `await` keyword for direct calls.** A function that reaches a suspension point infers
  `suspend`; callers just call it. `await` only exists on a `Task`, for work you started
  concurrently.
- **Structured concurrency only.** `spawn` needs a `task_scope` requirement, so the checker knows
  every task has an owner. There is no global spawn.
- **Cancellation is not an error.** `try` cannot catch it, `defer` always runs, and it arrives at
  suspension points and at the fuel checks the compiler already inserts.
- **Channels, select and flows live in the guest runtime**, not the host. Only time and IO reach
  the host.
- **One guest thread.** Tasks are separate FuseVM stacks swapped in and out of one VM; the host can
  have as many requests in flight as it wants.

## Suspension

```nieve title=suspend.nv
#![scope::import(sys::fs, members: [read_text])]
#![scope::import(sys::time, members: [sleep])]

function load_twice(_ path: Path) -> String {
    let first = read_text(path);    // a host operation: suspends this task
    sleep(#:Duration<Millis>(50));  // also a host operation (the host owns the clock)
    concat(first, read_text(path))
}

// Inferred:
// function load_twice(_ path: Path) -> String
// effects suspend throws FsError
// requires filesystem, clock;
```

A function with no `suspend` in its inferred effects can be called from a non-suspending context
(a parameter default, a compile-time evaluation, a host's synchronous call). That is the only
coloring, and it is inferred.

## Scopes and tasks

```nieve title=fan_out.nv
#![scope::import(nv::task, members: [tasks, spawn])]

function fetch_all(_ urls: Vec<Url>) -> Vec<Response> throws HttpError {
    tasks {
        let pending = urls.map { url -> spawn { fetch(url) } };   // Task<Response, HttpError>
        spawn { log("started \(pending.len()) requests") };       // Task<Unit, Never>
        pending.map { $0.await() }
    }
}
```

| Operation | Signature sketch | Notes |
| --- | --- | --- |
| `{nieve} tasks { }` | `{nieve} <T, effect E>(body: function() -> T effects E) -> T effects E` | waits for every child; a child failure cancels the siblings and the body, then rethrows |
| `{nieve} supervised { }` | same | children fail independently; unhandled failures go to the scope's failure handler |
| `{nieve} spawn { }` | `{nieve} <T, effect E>(body: function() -> T effects E) -> Task<T, E>`, `{nieve} requires task_scope` | one verb: `{nieve} Task<Unit, E>` is fire-and-own, any other `{nieve} T` is a value to `{nieve} await`; `{nieve} t.await() -> T effects suspend throws E` |
| `{nieve} task.join()`, `{nieve} task.cancel()` | | `{nieve} join` never throws the child's error; the scope does |
| `{nieve} with_timeout(d) { }` | `{nieve} -> T throws Timeout \| E` | cancels the body at the deadline; one canonical form (use `{nieve} try` for an `{nieve} Option`) |
| `{nieve} yield_now()` | | gives other ready tasks a turn |
| `{nieve} completable<T, E>()` | `{nieve} -> Task<T, E>` plus `{nieve} complete`/`{nieve} fail` | bridges callbacks; first writer wins (luastd roadmap) |
| `{nieve} mutex()`, `{nieve} semaphore(n)` | | `{nieve} m.with_lock { }`, `{nieve} s.with_permit { }` |

**Child effects belong to the scope.** Because `spawn` requires `task_scope`, a
child's typed errors are pending effects of the nearest scope, not of the call that spawned it.
The checker reports them on `tasks { }`, which is exactly the
`complete_scope(E, coroutine_scope)` transformation `docs/effects.md` sketches (the docs still use
the old requirement name). A function that spawns into its caller's scope carries
`requires task_scope` and lists the pending errors in its contract:

```nieve title=pending.nv
function start_watch(_ dir: Path) -> Task<Unit, WatchError | IndexError> {
    spawn { watch(dir).each { reindex($0) } }
}

// Inferred:
// function start_watch(_ dir: Path) -> Task<Unit, WatchError | IndexError>
// requires task_scope, filesystem;
// Pending at task_scope: suspend throws WatchError | IndexError.
```

**The root scope.** `nieve run` starts `main` inside a root `tasks` scope, so top-level code can
spawn without ceremony, and `main` returns only after its children finish (luastd ADR 0003's
`runBlocking` rule). A host that wants to stop children cancels the execution.

## Cancellation

- **Cooperative, at three kinds of points:** every suspension (host request, `join`, `await`,
  channel operation, `sleep`); every fuel check at a loop back-edge and function entry; and
  `ensure_active()`.
- **Free in CPU loops.** The compiler already inserts a fuel check that decrements a counter and
  parks at zero ([Embedding API](/notes/embedding-api#limits)). Cancelling a task sets its remaining
  fuel to zero; the next check parks, the scheduler sees the cancel flag and starts unwinding. Pure
  loops become cancellable with no extra instruction.
- **Unwinding runs `defer` blocks** innermost first. A cleanup may suspend (closing a host resource
  is a request) but is itself not cancellable and runs under a cleanup budget
  (`Limits::cleanup_fuel`, `Limits::cleanup_time`).
- **Not catchable.** `try` and `try_report` handle typed errors only (`docs/errors.md` §11). This is
  luastd ADR 0005's fix built into the language: no `pcall` loop can swallow a cancellation.
- **Observed at boundaries.** `exit { }` (the candidate outcome observer) sees
  `Cause::Cancelled` after the scope's cleanup has completed.
- **Host side effects are not undone.** An outstanding host request gets a `CancelRequest(id)`
  event; the host may still complete it, and the runtime drops a late answer.

## Channels

Channels are guest-runtime objects. Nothing about them reaches the host.

```nieve title=channel.nv
#![scope::import(nv::task, members: [tasks, spawn, channel])]

function pipeline(_ paths: Vec<Path>) -> Int throws FsError {
    tasks {
        let lines = channel<String>(capacity: .Buffered(64));
        spawn {
            defer { lines.close(); }
            for path in paths {
                for line in read_lines(path) { lines.send(line); }
            }
        };
        var count = 0;
        for line in lines {          // Iterator with effect Next = suspend
            if line.starts_with("TODO") { count = add(count, 1); }
        }
        count
    }
}
```

| Choice | Proposal | Why |
| --- | --- | --- |
| Type | `Channel<T, E = Never>` with views `SendChannel<-T>` and `ReceiveChannel<+T, E>` | variance as in `docs/generics.md`; `E` is the close cause type |
| Capacity | `.Rendezvous` (default), `.Buffered(n)`, `.Unlimited`, `.Conflated` | luastd's `cap`, `UNLIMITED`, `CONFLATED` |
| Overflow | `.Suspend` (default), `.DropOldest`, `.DropLatest` | luastd's overflow policies |
| `send(v)` | `effects suspend throws ChannelClosed` | |
| `receive()` | `-> Option<T> effects suspend throws E` | `None` after close and drain; a close cause `E` is thrown once drained |
| `try_send`, `try_receive` | non-suspending, return `Result`/`Option` | usable from non-suspending code |
| Iteration | `ReceiveChannel` implements `Iterator<T>` with `effect Next = suspend throws E` | `for` works; leaving the loop early cancels the channel (luastd's `each` semantics, made the default) |
| `produce { send -> }` | returns a `ReceiveChannel` owned by the current scope | consumer cancel stops the producer |
| `close(cause)` vs `cancel()` | close drains; cancel drops buffered values and cancels senders | luastd `Channel:close`/`cancel` |

**Why iteration cancels on early exit.** luastd kept `iter()` non-cancelling and documented the
trap ("Leaving the loop early does not cancel the producer… Use `each`"). Nieve can make the safe
behavior the only behavior: the `for` loop's iterator is registered in the loop's scope, and loop
exit runs its cleanup.

## Select

```nieve title=select.nv unchecked
enum Next { Command(Command), Stop, Idle }

function next_step(_ commands: ReceiveChannel<Command>, _ shutdown: ReceiveChannel<Unit>) -> Next {
    select([
        shutdown.on_receive { _ -> .Stop },
        commands.on_receive { .Command($0) },
        on_timeout(#:Duration<Millis>(250)) { .Idle },
    ])
}
```

- **Exactly one clause commits** (luastd ADR 0009): a losing receive leaves its value in the
  channel; a losing send leaves nothing behind. Registrations are withdrawn before the handler runs.
- **Biased by default** (clauses checked in order), `select_unbiased` shuffles.
- Clause kinds: channel `on_send`, `on_receive`, `on_receive_or_closed`, `task.on_join`,
  `task.on_await`, `on_timeout`, and **host-backed clauses**: any host stream's `on_next`, so a
  task can wait on stdin, a process's stdout and a channel at once.
- The result type is the union of the handlers' results, and the effects are the union of their
  effects.

## Flows

```nieve title=flow.nv unchecked
struct TodoCount { path: Path, count: Int }

function todo_counts(_ root: Path) -> Flow<TodoCount, FsError> {
    walk(root)                                   // a host stream of entries
        |> flow
        |> $$.filter { $0.extension() == "rs" }
        |> $.map { entry -> TodoCount(path: entry.path, count: count_todos(entry.path)) }
}

function report(_ root: Path) throws FsError {
    todo_counts(root).collect { if $0.count > 0 { print("\($0.path): \($0.count)") } }
}
```

- `Flow<T, E>` is **cold**: nothing runs until a terminal (`collect`, `to_vec`, `first`, `fold`,
  `count`). Operators return new flows.
- The `map` and `filter` lambdas may suspend; their effects join the flow's `E` through the usual
  effect parameter.
- `buffer(n)` and `flow_on(task)` introduce a channel between upstream and downstream; that is the
  only place concurrency enters a flow.
- Hot flows (`SharedFlow`, `StateFlow`, `share_in`, `state_in` with `while_subscribed`) come in a
  second batch. luastd already specifies them; the Rune editor example will want `StateFlow` for
  UI state.

## How it runs

**Tasks are FuseVM stacks.** The VM's `stack`, `frames` and `ip` are public fields
([FuseVM](/notes/fusevm#execution-state-calls-and-frames)). A task is a saved
`{ stack, frames, ip, fuel, cancel }` record; switching tasks is three `mem::swap` calls on one
`VM`, O(1) with no copying. The chunk and the Nieve heap are shared.

**The scheduler is in the runtime, not the host.**

```text title=scheduler
loop:
  task = ready.pop_front()            // FIFO: fair and deterministic
  if none:
    if outstanding host requests:    return Progress::Pending(requests)
    if timers or nothing to wait on: return deadlock defect (guest bug)
  swap task into VM; run until it parks
  park reasons:
    HostCall(req)       -> record req id -> task; return Progress::HostCall (or batch, below)
    Wait(channel/task)   -> enqueue on that object's waiter list
    Quantum             -> slice fuel exhausted: push_back(task)  (preemption)
    Budget              -> execution fuel exhausted: return Progress::Budget
    Done/Failed         -> complete Task, wake joiners, propagate to scope
```

- **Preemption without threads.** Each task gets a slice of fuel (for example 10,000 units) per
  turn; the same back-edge check that enforces the execution budget yields to the next ready task.
  A busy loop cannot starve a UI task.
- **Many outstanding requests.** Each host call gets a request id and parks only its task. The run
  loop keeps going until no task is ready, so one turn can emit many requests; the driver may
  answer them in any order. See [Decisions](/notes/decisions).
- **Deterministic.** Given the same host answers in the same order, the schedule is the same. Tests
  can replay a run, and a test host can virtualize time (the clock is a host capability, so
  `sleep` is a request, which gives kotlinx `runTest`-style virtual time for free).
- **Guest-only waits never cross.** A task waiting on a channel, another task or a mutex is woken by the
  runtime; the host only sees requests for IO and time.

## Mapping to luastd

| luastd (Lua) | Nieve |
| --- | --- |
| `{lua} async.scope(fn)` | `{nieve} tasks { }` |
| `{lua} async.supervisor_scope(fn)` | `{nieve} supervised { }` |
| `{lua} async.launch(fn)`, `{lua} async.async(fn)` | `{nieve} spawn { }` (a `{nieve} Task<Unit, E>` or a `{nieve} Task<T, E>`) |
| `{lua} async.await(d)`, `{lua} async.try_await(d)` | `{nieve} t.await()`, `{nieve} try { t.await() }` |
| `{lua} async.finally(body, cleanup)` | `{nieve} defer { }` |
| cancellation-aware `{lua} pcall` | `{nieve} try` never sees cancellation |
| `{lua} async.channel(cap, overflow)` | `{nieve} channel<T>(capacity:, overflow:)` |
| `{lua} ch:each(fn)` vs `{lua} ch:iter()` | `{nieve} for v in ch` (always cancels on early exit) |
| `{lua} async.select(...)` | `{nieve} select([...])` |
| `{lua} flow.new(body)`, `{lua} flow.from_callback` | `{nieve} flow { emit -> }`, host streams |
| `{lua} with_timeout_or_null` | `{nieve} try { with_timeout(d) { } }` |

The Lua port of the kotlinx test inventory is the natural conformance suite: translate the luastd
specs to Nieve once the runtime runs.

## Open points

- Exact syntax for the pending-effects part of a contract (shared with `resource_scope`).
- Whether `Duration` literals get a shorter form than `#:Duration<Millis>(250)`.
- Parallel guest execution (isolated VMs exchanging encoded values over channels) is future work;
  channels are designed so a cross-VM channel can be added without changing their API.
