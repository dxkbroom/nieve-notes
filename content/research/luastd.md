---
title: luastd, the MVP to match
summary: What the Rust/mlua luastd runtime already covers (structured async, channels, select, Flow, fs, env, process with streaming and pipelines, permissions and prompts), and which of its decisions carry over to Nieve.
status: research
order: 50
updated: 2026-12-10
---

> **Source.** The luastd checkout at `2553d40` (Dec 2026), mostly `PLAN.md`, `GLOSSARY.md`,
> `docs/adr/0001-0010`, `docs/process.md`, `docs/todo/` and the EmmyLua stubs in
> `crates/luastd_runtime/definitions/luastd/`. Paths below are relative to the checkout.

## What it is

luastd is "a Lua standard library written in Rust, plus a runtime that embeds it with
permission-checked IO and structured async" (`README.md`). Three crates (`PLAN.md`, Crates):

| Crate | What it holds |
| --- | --- |
| `luastd` | Pure modules (`path`, `formatx`, `semver`). No IO; `clippy.toml` disallows IO methods so the compiler proves it. |
| `luastd_runtime` | The embedding runtime: typestate `Builder`, sandboxed globals, `EffectModule`s behind `fs`/`env`/`process` features, async, prompter, EmmyLua publishing. |
| `luastd_lua` | A cdylib exposing only the pure modules to plain Lua through lux. |

The host shape (`PLAN.md`, Runtime shape):

```rust title=luastd_host.rs
let rt = luastd_runtime::Runtime::builder()   // pure modules: always installed
    .permissions(perms)                        // Builder<WithPermissions>
    .prompter(MyPrompter)                      // optional, async (ADR 0004)
    .effect::<Fs>()
    .effect::<Process>()
    .build()?;
rt.run(async |lua| {
    lua.load(init_lua).exec_async().await?;    // implicit root scope
    host_loop(lua).await
})?;
```

## The vocabulary (`GLOSSARY.md`)

- **Floor**: the pure modules a host cannot opt out of. **Effect module**: a module that performs IO
  and can only be installed once the builder has a `PermissionsContainer`.
- **Prompter**: the host's *async* answer to a permission still in the `prompt` state; the answer is
  recorded back in the container.
- **Structured error**: a table with `kind`, `message`, optional `cause` and context fields. It keeps
  its identity through Rust frames (ADR 0006).
- **Scope, supervisor scope, Job, Deferred, root scope**: Kotlin's structured concurrency, renamed
  for Lua. **Cancellation point**: a suspension (`delay`, `join`, `receive`, a prompt) where a
  cancelled coroutine receives the cancellation error.
- **Channel** (hot), **Flow** (cold), **SharedFlow**, **StateFlow**, **Select clause**,
  **Sharing policy**.
- **Canonical form**: one spelling per operation; another form must compose differently (ADR 0007).

## API surface

### Async (`definitions/luastd/async.lua`)

| Group | Operations |
| --- | --- |
| Scopes | `scope`, `try_scope`, `supervisor_scope`, `with_timeout`, `with_timeout_or_null` (`:269-317`) |
| Jobs | `launch`, `launch_lazy`, `async`, `async_lazy`, `completable_deferred`, `join`, `join_all`, `await`, `try_await`, `await_all` (`:135-260`) |
| Select | `select`, `select_unbiased`, `on_timeout`, `on_join`, `on_await`, channel `on_send`/`on_receive`/`on_receive_catching` (`:214-252`, `:480-492`) |
| Context | `coroutine_name`, `context`, `with_context`, `current_context`, `supervisor_job` |
| Cancellation | `Job:cancel`, `on_cancel`, `is_active`, `ensure_active`, `await_cancellation`, `is_cancellation`, `finally` (`:372-410`) |
| Channels | `channel(cap, overflow)` with `UNLIMITED`, `CONFLATED` and `"suspend" \| "drop_oldest" \| "drop_latest"`; `send`, `try_send`, `receive`, `try_receive`, `receive_catching`, `close(cause)`, `cancel(cause)`, `iter`, `each`, `debounce`; `produce`, `debounce`, `throttle` (`:431-573`) |
| Sync | `mutex`, `semaphore` (`:577-654`) |

### Flow (`definitions/luastd/flow.lua`, `docs/todo/flow-api-sketch.md`)

Cold flows built with `flow.new(body)`, `flow.from(values)` and `flow.from_callback(register)`;
terminals (`collect`, `to_list`, `first`, `single`, `fold`, `reduce`, `count`, `associate*`,
`group_by`); operators (`map`, `filter`, `take`, `on_each`, `on_start`, `on_empty`,
`on_completion`, `zip`, `merge`, `transform_latest`, `flow_on`); hot sharing with `share_in` and
`state_in` under `eagerly`, `lazily` and `while_subscribed(stop, replay_expiry)`.

### Effect modules

- **fs** (`definitions/luastd/fs.lua`): `read`, `write`, `list`, `stat`, `mkdir`, `remove`, `rename`,
  each with a `try_*` twin returning `ok, value | err`. All `---@async`, implemented on `tokio::fs`
  (`src/fs.rs:306-589`). Whole-file reads and writes only; no handles, no streaming reads.
- **env** (`definitions/luastd/env.lua`): `get`, `has`, `set`, `unset`, `vars` over an **env
  overlay**: writes change the runtime's view, never the process environment.
- **process** (`definitions/luastd/process.lua`, `docs/process.md`):
  - `run(argv, opts)` captures stdout and stderr concurrently, 8 MiB per stream by default
    (`max_output_bytes`); a nonzero exit is a status, not an error.
  - `spawn(argv, opts)` returns a live `Child`: `pid`, `kill`, `wait`, `stdin`/`stdout`/`stderr` as
    `Reader` (`read(n)`, `read_all(max)`, `lines()`) and `Writer` (`write`, `close` for EOF), and
    `terminal()` with the `process-pty` feature (`read`, `write`, `resize`, `close`).
  - `pipeline(stages, opts)` connects children and reports per-stage status.
  - IO modes: `"pipe" | "inherit" | "ignore" | { file = path }`, plus `{ bytes = s }` for stdin.
  - Argv is always an array; no shell string parsing.
- There is **no net module** and no timers beyond `delay`.

## How it works

- **One thread per Lua state** (ADR 0002): mlua's `Lua` is not `Send`; userdata and closures use
  `Rc`/`RefCell`. Blocking and parallel work leave the thread and hand results back.
- **The runtime owns the executor** (ADR 0003): a current-thread tokio runtime plus a `LocalSet`.
  The host's main loop is one more local task; a TUI host puts `tokio::select!` over input, redraws
  and messages from Lua inside `run`. A lower-level "drive it from your own loop" API is deferred
  (`PLAN.md`, Deferred).
- **Permissions** are deno's `PermissionsContainer` with `query_*`, `request_*` and `check_*` per
  descriptor (`src/fs.rs:35-78`, `src/process.rs:52-65`): read and write paths, env names, run
  targets (the *resolved executable*). Denial raises `kind = "PermissionDenied"` with `permission`
  and `target` fields.
- **Prompts are async and host supplied** (ADR 0004): a check in the `prompt` state awaits the
  host's `Prompter`, so only the asking coroutine waits and the TUI keeps drawing the question. No
  prompter means denied.
- **Sandboxed globals** (`src/sandbox.rs`): no `io`, `os` trimmed to clock functions, no
  `dofile`/`loadfile`, text-only `load`, `require` sees only preloads.
- **Cancellation cannot be swallowed** (ADR 0005): the runtime replaces `pcall`/`xpcall` with
  versions that rethrow the single `Cancelled` error. Cleanup is `async.finally`.
- **Scopes own subprocesses** (ADR 0010): scope exit closes pipes and terminates and reaps remaining
  direct children before the scope publishes its result.
- **Selection commits exactly one operation** (ADR 0009): losing registrations are withdrawn before
  the handler runs; a losing receive leaves the value, a losing send leaves nothing. Hosts add native
  clauses through the `SelectWait` trait, whose `poll_commit` must not commit when pending
  (`src/select.rs:20-26`).
- **Callback sources** (ADR 0009): `flow.from_callback` gets a non-suspending `push` and `close`, a
  64-slot buffer whose overflow is reported to the callback, and a mandatory cleanup function.
- **Behavior is specified by Kotlin's tests** (ADR 0009): 375 direct and 517 adapted ports of
  kotlinx.coroutines 1.11.0 tests, with every excluded case classified.

## What carries over to Nieve

| luastd decision | Nieve consequence |
| --- | --- |
| Floor vs effect modules | Bundled intrinsics (no authority, synchronous) vs host operations (always a request). Same split as [Host boundary](/notes/host-boundary#proposal-the-crossing-points). |
| Async prompts that suspend only the asker | A host answers a request whenever it likes; a prompt is just a slow answer. No separate prompt protocol. |
| Uncatchable cancellation | Nieve gets this for free: `try` handles typed errors only, and cancellation is a `Cause`, not an error (`docs/errors.md` §11). |
| `try_*` twins | Not needed: `try { fs.read(p) }` already returns `Result`. One canonical form per operation. |
| Scopes own subprocesses and pipes | Host resources are registered in the owning `resource_scope`; scope close is a host event. |
| Select commits one operation | Same contract for guest channels and for host-backed clauses. |
| Callback flow with bounded buffer | Host streams use credit-based backpressure instead of a fixed 64-slot buffer; see [Host operations](/notes/host-operations#streaming). |
| Runtime owns the executor; own-loop API deferred | Nieve inverts it: the `Progress` loop *is* the low-level API, and a tokio-backed `Runtime::run` is a convenience layer on top. |
| Argv arrays, no shell strings | Nieve keeps argv as data. The shell syntax builds argv at compile time; see [Shell language](/notes/shell-language). |
| Kotlin tests as the spec | Port the same luastd specs to Nieve; they already encode the semantics. |

## Gaps luastd leaves open

- **No net**, no streaming file reads, no file handles, no watchers. The Nieve MVP adds
  `fs.open` with streams and a `net` host package as declarations from day one, even if the first
  host leaves them unimplemented.
- **Untyped values across channels** (`Channel<T = any>`, "Element types are not checked"). Nieve's
  checker types channel elements and the effects of their operations.
- **One executor shape.** A host that already has an event loop cannot drive luastd step by step.
