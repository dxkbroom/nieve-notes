---
title: Host boundary
summary: Where control passes between a host and Nieve. Only at suspension? At every host call? How Lua and Monty answer it, and a proposal.
status: research + proposal
order: 40
updated: 2026-12-10
---

> Nieve source citations use [commit 37a81e8](https://github.com/dxkbroom/nieve/commit/37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9).

## The short answer

- **Lua** crosses the boundary **synchronously at every host call**: Lua calls a C function on the
  same C stack, and C calls Lua the same way. Suspension (a coroutine yield) is a separate,
  opt-in crossing.
- **Monty** crosses **only at suspension points**, and every host interaction is one: host
  function calls, OS calls, undefined-name lookups, lazy host attributes, and the moment every
  task is waiting on host futures. "The interpreter never calls out."
- **FuseVM** today runs host code synchronously inside the dispatch loop (builtins, extension
  handlers, host traits), and also has a park-and-resume pattern for its scheduler.
- **Nieve's docs** pick the Monty side: a host-backed operation suspends the guest and becomes a
  typed request (`docs/architecture.md:127-131@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/capabilities.md:23-25@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).

**Proposal.** In Nieve, control passes to the host at suspension points, and **every host-backed
operation is a suspension point**. Not every suspension reaches the host, though: tasks waiting on
each other are resumed by the runtime itself. A few more events also return control to the host:
fuel exhaustion, completion, scope lifecycle and cancellation.

## Lua: synchronous calls, opt-in yields

From the [Lua 5.4 reference manual](https://www.lua.org/manual/5.4/manual.html):

- **Host functions** are `lua_CFunction`: `int f(lua_State *L)`. Arguments arrive on the Lua
  stack, results are pushed back, and the return value is the number of results (`4.6`,
  `lua_CFunction`). The C function runs to completion before Lua continues.
- **Errors** use `longjmp`; `lua_pcall` sets a recovery point (`4.4`).
- **Coroutines.** `lua_resume(L, from, nargs, &nresults)` "returns when the coroutine suspends
  or finishes", with `LUA_YIELD` or `LUA_OK` (`lua_resume`).
- **Yielding from C.** Because yields use `longjmp`, a C frame cannot survive a yield. Lua raises
  an error on a yield across an API call except through `lua_yieldk`, `lua_callk` and
  `lua_pcallk`, which take a continuation function `k` that Lua calls on resume (`4.5`).
- **Budgets.** `lua_sethook(L, f, LUA_MASKCOUNT, n)` calls a hook every `n` instructions, and
  count and line hooks may yield (`4.7`, `lua_sethook`). That is how hosts preempt or limit Lua.
- **Memory.** Every state allocates through a host-supplied `lua_Alloc` (`lua_Alloc`).
- **Sandboxing** comes from controlling what the environment contains: which libraries are opened
  and what `_ENV` holds (`2.2`).

```c title=lua_host.c
static int get_data(lua_State *L) {
    lua_Integer n = luaL_checkinteger(L, 1);
    lua_pushinteger(L, n * 7);          /* runs right now, on Lua's C stack */
    return 1;
}

static int fetch(lua_State *L) {         /* wants to wait: must yield with a continuation */
    start_async_fetch(luaL_checkstring(L, 1));
    return lua_yieldk(L, 0, 0, fetch_done);
}
```

## Monty: every host interaction suspends

- "When sandboxed code reads a name it never defined, execution suspends… The interpreter never
  calls out; it stops and waits to be told what happened." (`docs/host-functions.md:7-9`)
- The suspension kinds are `FunctionCall`, `OsCall`, `NameLookup` and `ResolveFutures`, each
  carrying the source position of the expression that suspended (`docs/quickstart/rust.md:116-125`).
- Async host functions can return a pending future the guest awaits later. When every task is
  blocked, the run yields `ResolveFutures` (`rust.md:395-398`). Guest tasks waiting on each other
  do not surface to the host.
- One exception in pool mode: with streamed async calls, calls the sandbox does not await at once
  are sent mid-turn without suspending (`rust.md:127-139`).
- Time budgets count only time spent executing guest code; "waiting for host functions… does not
  spend either duration budget" (`docs/resource-limits.md`, Time).
- `max_suspensions` caps host interactions per session (`resource-limits.md:164`).

## FuseVM: synchronous hooks plus parking

Builtins (`fn(&mut VM, u8) -> Value`) and extension handlers run inside `exec_op` and return before
the next op (`fusevm src/vm.rs:124-128`). Scheduler ops instead store a request, halt, and let the
driver resume the VM past the op (`src/vm.rs:923-932`, README `0x0C`). An extension handler can
park the same way through the public `request_halt()` (`src/vm.rs:985-987`). See
[FuseVM](/notes/fusevm).

## What Nieve's docs already say

- "Host calls suspend the relevant guest computation and emit typed requests; Rust dispatches
  operations and submits encoded responses." (`docs/architecture.md:127-129@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`)
- "Calling a host-backed operation suspends the relevant computation and returns a typed request
  to Rust." Reading a contextual reference "need not suspend if resolved locally"
  (`docs/capabilities.md:23-26@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
- The example `find_user` infers `suspend`, `throws DatabaseError` and `requires
  replica_database` (`docs/embedding.md:110-118@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
- The schematic driver loop polls with an instruction budget and handles `HostCall`,
  `CancelHostCall`, `ScopeOpened`, `ScopeClosing` and `Completed` events, and must not block other
  guest tasks while one waits (`docs/embedding.md:158-190@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
- Today, host package functions declare their effects in their `.nv` signatures; a host iterator
  method can declare its `Next` effect (`docs/embedding.md:196-201@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`). Automatic suspension of every host
  call is the documented direction, not something the analyzer does today.

## Proposal: the crossing points

| Event | Direction | Who resumes |
| --- | --- | --- |
| `start(entry, args)` | host to guest | guest runs until the next event |
| Host-backed call | guest to host | host, with `Return`, `Throw` or `Denied` |
| All tasks waiting on the host | guest to host | host settles one or more requests |
| Fuel exhausted | guest to host | host may add fuel or cancel |
| Scope opened or closing with host resources | guest to host (event) | host acknowledges |
| Completion or failure | guest to host | none: `Exit` |
| Task waits on another task, channel, timer inside the guest | stays inside | the runtime scheduler |
| Bundled intrinsics (string, math, collections) | no crossing | they run as builtins, synchronously |

Two kinds of native code, kept apart:

1. **Trusted intrinsics** from the bundled `nv` package: compiled to `CallBuiltin` or
   `Extended`, synchronous, no authority, no `suspend` effect.
2. **Host capabilities** from host packages: always request and response, always a suspension
   point, always authorized per request.

Making every host call a suspension point means anything that reaches a host function infers
`suspend`. That is honest (the host might do IO) and keeps one mental model, but it spreads the
effect widely. The alternative is to let a host declare a function as synchronous and pure, run it
inline as a builtin, and give up snapshots and authorization at that call. That is an open
question below.

**Cost of a crossing on FuseVM.** Parking returns from `VM::run` and re-enters it. There is no
stack copying, because the guest's frames stay in the VM. That is cheaper than Lua's
`longjmp`-based yield from C and similar in spirit to Monty's frame exit.

```compare old=lua_driver.c new=nieve_driver.rs
// Lua: the host drives a coroutine
lua_State *co = lua_newthread(L);
lua_getglobal(co, "main");
int nres;
int status = lua_resume(co, L, 0, &nres);
while (status == LUA_YIELD) {
    answer_request(co, nres);      // push the result of whatever the yield asked for
    status = lua_resume(co, L, 1, &nres);
}
=====
// Nieve (proposed): the host drives an execution
let mut progress = program.start("main", vec![], grants, limits)?;
loop {
    progress = match progress {
        Progress::HostCall(call) => call.resume(dispatch(&call))?,
        Progress::Budget(paused) => paused.resume(Limits::more())?,
        Progress::Pending(tasks) => tasks.resume(settle(&tasks))?,
        Progress::Done(exit) => break exit,
    };
}
```

## Unknowns

- Callback re-entrancy: can a host, while answering a request, call back into the same guest?
  Lua allows it (`lua_call` from a C function). Monty's model has no such path. The Nieve docs list
  "callback reentrancy" as open (`docs/capabilities.md:106-107@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`).
- Whether host-driven calls into pure guest functions (the Ratatui "host-driven" shape in
  `docs/embedding.md:232-235@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`) should share the same `Progress` API or get a simpler synchronous one.
