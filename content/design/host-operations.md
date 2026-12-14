---
title: Host operations and streaming
summary: Proposal for declaring Nieve operations in .nv host packages that any host may implement: call, resource and stream kinds, credit-based backpressure, the sys package MVP drawn from luastd, the grants and prompt model, and the Rust side.
status: proposal
order: 20
updated: 2026-12-10
---

> **Status.** A proposal, pending review. It extends what exists today: host packages are ordinary
> `.nv` modules whose bodyless functions the host implements (`docs/embedding.md:42-57`), a host
> iterator can declare its `Next` effect (`examples/host/net/lines.nv`), and
> `Snapshot::host_calls` lists every host function a module reaches. The MVP surface is luastd's
> ([luastd](/notes/luastd#api-surface)) plus what luastd lacks (streams, handles, net).

## The idea

An **operation** is a bodyless function in a host package. Its signature is the whole contract:
argument and result types, typed errors, the `suspend` effect, and the requirement that carries
authority. The analyzer type-checks scripts against it before any host code exists. A host then
**chooses which operations to implement**; the engine compares what a program reaches with what
the host implements and refuses to start if anything is missing. So Nieve can declare `sys::net`
on day one, and a host that has no network says so at start, not halfway through a run.

```nieve title=sys/fs.nv
#![scope::import(sys::io, types: [ByteSource, ByteSink, IoError])]

pub requirement filesystem: Filesystem;

pub enum FsError {
    NotFound { path: Path },
    PermissionDenied { path: Path },   // the OS said no; not a grant denial
    AlreadyExists { path: Path },
    NotADirectory { path: Path },
    Io { path: Path, message: String },
}

pub struct Stat {
    kind: FileKind,
    size: UInt64,
    modified: Option<Instant>,
    mode: Option<UInt32>,
}

#[host::resource]
pub struct File {}                     // opaque: no fields, cannot be built by guest code

pub function read(_ path: Path) -> Bytes throws FsError;
pub function read_text(_ path: Path) -> String throws FsError;
pub function write(_ path: Path, _ contents: Bytes) -> Unit throws FsError;
pub function stat(_ path: Path) -> Stat throws FsError;
pub function list(_ path: Path) -> Vec<DirEntry> throws FsError;
pub function open(_ path: Path, mode: OpenMode = .Read) -> File throws FsError;

pub function reader(_ file: File, chunk: Int = 65536) -> ByteSource;
pub function writer(_ file: File) -> ByteSink;
pub function walk(_ root: Path, hidden: Bool = false) -> Source<DirEntry, FsError>;
pub function watch(_ root: Path) -> Source<FsEvent, FsError>;
```

Every one of these infers `effects suspend` and `requires filesystem` (decision D3 in
[Decisions](/notes/decisions)). The declaration does not spell either out; registering the module
as a host package does (every bodyless function of a host package is an operation, and the package
names the requirement it is reached through).

## Three kinds of operation

| Kind | Declared as | Crossing |
| --- | --- | --- |
| **Call** | returns a value type | one request, one response: `Return(value)`, `Throw(error)` or `Denied(reason)` |
| **Resource** | returns a `#[host::resource]` struct | one request; the response is a handle registered in the caller's `resource_scope` |
| **Stream** | returns `Source<T, E>`, `Sink<T, E>`, `ByteSource` or `ByteSink` | one open request, then pull or push requests under a credit window |

### Resources

A `#[host::resource]` struct crosses as an unforgeable handle: an `(execution, slot, generation)`
triple the runtime mints, stored in FuseVM as an `Obj` index. Guest code cannot read its fields
(it has none), construct one, or keep one alive past its scope.

- **Scoped by default.** The runtime registers the handle in the active `resource_scope`. Scope
  exit sends `Release(handle)` requests (luastd ADR 0010: scopes own subprocesses and pipes).
  `using(fs.open(p))` is still the way to make the release explicit and observable.
- **Generation-checked.** A handle used after release fails with a defect and never reaches a
  reused host slot.
- **Not serializable across executions.** A snapshot records handles as outstanding; restore asks
  the host to re-open or fail them ([Decisions](/notes/decisions), D8).

This is the "deliberate opaque, scoped resource protocol" that `docs/capabilities.md` asks for,
without letting native objects into the VM.

## Streaming

```nieve title=sys/io.nv unchecked
pub trait Source<T, E> : Iterator<T> {
    effect Next = suspend throws E;
}

pub struct ByteSource {}                // Source<Bytes, IoError>, plus lines() and read_to_end
pub struct ByteSink {}                  // write(Bytes), flush(), close()

pub function lines(_ source: ByteSource, max_line: Int = 1048576) -> Source<String, IoError>;
pub function read_to_end(_ source: ByteSource, limit: Int = 8388608) -> Bytes throws IoError | TooLarge;
```

### Pull with credit

A source never pushes more than the guest asked for.

```text title=pull_protocol
guest: Open(op = fs.reader, args)        -> host: Opened(stream 7)
guest: Pull(stream 7, credit 4)          -> host: Items(stream 7, [c1, c2, c3])      // up to 4
guest: Pull(stream 7, credit 4)          -> host: Items(stream 7, [c4], end = true)
guest: Cancel(stream 7)                  -> host: drops the reader                    // on early exit
```

- **Prefetch.** The runtime keeps a small buffer per stream. `next()` takes from the buffer without
  crossing; when the buffer falls below half, the runtime issues the next `Pull` before it is
  empty, so a steady consumer rarely waits. At most one `Pull` per stream is outstanding.
- **Batching.** One `Items` response carries many items. Reading a 1 GB file in 64 KiB chunks with
  credit 8 is about 2,000 crossings, not 16,000.
- **Bytes stay bytes.** `ByteSource` items are `Bytes` chunks. Line splitting and UTF-8 decoding
  are bundled intrinsics that run in the guest without crossing. `max_line` and `limit` bound
  memory (luastd's 8 MiB `max_output_bytes` default is kept for `read_to_end`).
- **Backpressure is real.** If the guest stops pulling, the host stops reading. For a child
  process the pipe fills and the child blocks, which is what a shell user expects.

### Push with acknowledgement

```text title=push_protocol
guest: Write(sink 3, [b1, b2])           -> host: Accepted(sink 3, bytes = 128 KiB)
guest: Flush(sink 3)                     -> host: Flushed(sink 3)
guest: Close(sink 3)                     -> host: Closed(sink 3)
```

- **Write-behind window.** `write` returns as soon as the bytes fit in the sink's window (default
  256 KiB of unacknowledged data) and suspends only when the window is full. `flush` waits for every
  acknowledgement. `close` flushes, then releases.
- **stdout is a sink.** `print` writes to the execution's stdout sink, so printing is buffered and
  batched like any other write, and a host embedding Nieve in a GUI decides where stdout goes.

### Callback sources

Host events that are not pull-based (file watches, UI events, signals) still present as a
`Source`. The host queues events and answers `Pull` from the queue. The queue is bounded per
stream, and overflow follows a policy declared on the operation:

```nieve title=sys/term.nv
#[host::overflow(.DropOldest, capacity: 256)]
pub function events() -> Source<TermEvent, TermError>;
```

That replaces luastd's fixed 64-slot `flow.from_callback` buffer with a declared, typed policy.

### Select over streams

Every `Source` provides `on_next`, a select clause. Selecting on a source whose buffer is empty
issues (or reuses) its `Pull`; losing the select leaves any delivered items in the buffer, so
nothing is lost (luastd ADR 0009's commit rule).

```nieve title=follow.nv unchecked
function follow(_ child: Child, _ input: Source<TermEvent, TermError>) throws IoError | TermError {
    let out = lines(child.stdout);
    loop {
        select([
            out.on_next { line -> print(line) },
            input.on_next { ev -> if ev == .Key(.Ctrl("c")) { child.kill(); } },
        ])
    }
}
```

## The sys MVP

The operations a general-purpose host (the `nieve` CLI, a shell, an editor) implements, grouped as
host packages so an embedder can register only some of them. Bold package names are covered by
luastd today; the rest are declared on day one and may be unimplemented by early hosts.

| Package | Operations | Requirement and grant descriptor |
| --- | --- | --- |
| **`sys::env`** | `get`, `has`, `set`, `unset`, `vars` over an overlay; `cwd` | `environment`; env names |
| **`sys::fs`** | `read`, `read_text`, `write`, `list`, `stat`, `mkdir`, `remove`, `rename` (luastd); `append`, `copy`, `open`, `reader`, `writer`, `walk`, `glob`, `watch`, `temp_dir` (new) | `filesystem`; read and write path prefixes |
| **`sys::process`** | `run`, `spawn` (`stdin`/`stdout`/`stderr` as streams, `wait`, `kill`, `pid`), `pipeline`, `terminal` (PTY) | `processes`; resolved executable paths |
| `sys::time` | `now`, `monotonic`, `sleep`, `interval` (a `Source<Instant>`) | `clock`; always granted, virtualizable |
| `sys::term` | `stdin`, `stdout`, `stderr` (streams), `is_tty`, `size`, `events`, `prompt`, `raw_mode` | `terminal` |
| `sys::net` | `fetch(Request) -> Response` with streaming bodies; `connect` and `listen` later | `network`; `host:port` patterns |
| `sys::random` | `bytes`, `int`, `float` | `entropy`; seedable by the host |
| `sys::signal` | `signals() -> Source<Signal>` | `signals` |
| `sys::permissions` | `query(descriptor)` | none |

Choices carried from luastd:

- **Argv is data.** `process.run(argv: Vec<String>, …)` never parses a shell string. The shell
  layer builds argv at compile time ([Shell language](/notes/shell-language#commands-are-values)).
- **A nonzero exit is a status, not an error** for `run` and `wait`. `Cmd.text()` in the shell
  layer is the convenience that throws `ProcessFailed`.
- **IO modes** `.Pipe`, `.Inherit`, `.Null`, `.File(Path)`, `.Bytes(Bytes)`: the luastd set.
- **Env overlay**: `set` changes the execution's view and what children inherit, never the host
  process environment.
- **Scopes own children** (ADR 0010): scope exit closes pipes and terminates and reaps remaining
  direct children.

## Authority: grants, checks, prompts

```text title=layers
semantic registry      what operations exist, their types and requirements     (analyzer)
grant policy           what this execution may do, per descriptor               (host, per execution)
dispatcher             how an operation is implemented                          (host)
```

These are the three layers of `docs/capabilities.md`. Concretely:

1. **Preflight.** At `start`, the engine computes the operations the entry point reaches (already
   available as `Snapshot::host_calls`) and their requirements. Missing implementations fail the
   start. Requirements with no grant at all fail the start too, with a message that lists them,
   the way `deno run` asks for `--allow-*` flags.
2. **Per-request check.** Each request names an operation and carries encoded arguments; the host's
   policy extracts a descriptor (the path, the env name, the resolved executable, the `host:port`)
   and checks it, as luastd does with deno's `check_open`, `check_run` and env checks. The guest
   never asserts its own descriptor.
3. **Prompts are slow answers.** A descriptor in the ask state keeps the request pending while the
   host asks the user (a TUI modal, a CLI prompt, an editor dialog). Only the requesting task waits;
   other tasks keep running and the host keeps drawing. That is luastd ADR 0004 with no extra
   protocol: from the guest's side, a prompt is just a slow host call.
4. **Denial is a policy failure** (D9): the requesting task fails with `Cause::Denied`, which
   `try` does not catch. A guest that wants to adapt asks first:

```nieve title=permission_query.nv unchecked
#![scope::import(sys::permissions, members: [query])]

function maybe_cache(_ dir: Path) -> Option<Path> {
    match query(.Write(dir)) {
        .Granted -> .Some(dir),
        .Ask | .Denied -> .None,
    }
}
```

## The Rust side

```rust title=host.rs
// Generated from the host package by `nieve bindgen sys/fs.nv` (proposal):
pub trait Fs {
    async fn read_text(&self, cx: &Cx, path: PathBuf) -> Result<String, FsError>;
    async fn open(&self, cx: &Cx, path: PathBuf, mode: OpenMode) -> Result<Resource<File>, FsError>;
    fn reader(&self, cx: &Cx, file: &Resource<File>, chunk: usize) -> Box<dyn PullSource<Bytes, IoError>>;
    // ...
}

let engine = Engine::new();
engine.register_host(sys::fs::package())?;            // semantic registry
let program = engine.compile(source)?;
let required = program.required_ops();                 // preflight data
let dispatcher = Dispatcher::new()
    .with(sys::fs::bind(MyFs))
    .with(sys::process::bind(MyProcess));
dispatcher.check_implements(&required)?;               // fails before start
let exec = program.start("main", args, grants, limits)?;
let exit = nieve_runtime::tokio::drive(exec, &dispatcher).await?;   // convenience driver
```

- **Bindings are generated**, so a host's implementation is type-checked against the `.nv`
  declaration. Changing a declaration breaks the host build, not a run.
- **Two drivers.** The raw `Progress` loop ([Embedding API](/notes/embedding-api)) for hosts with
  their own event loop (an editor, a game), and a tokio driver for the CLI that answers requests
  concurrently on a `LocalSet` (luastd ADR 0003's executor, offered as a library instead of
  imposed).
- **Operation identity** on the wire is the declaration's stable identity
  `(package, module path, name, signature hash)`. `#[host::op(name: "fs.read", since: 1)]` pins a
  name across renames for long-lived protocols such as a subprocess pool.

## Performance notes

- **Crossing cost.** A host call parks the VM and returns from `VM::run`; there is no stack
  copying. A host can answer a request inside the same driver turn (an immediate answer), so cheap
  operations such as `env.get` cost a park and a resume, not an event loop round trip.
- **Batched turns.** The scheduler runs every ready task before returning `Pending`, so ten tasks
  each reading a file produce ten requests in one turn, answered concurrently.
- **Large values.** `Bytes` and `String` cross as `Arc`-backed buffers, matching FuseVM's
  `Str(Arc<String>)`; an in-process host does not copy at the boundary.
- **Hot pure helpers** (hashing, regex, JSON) are bundled intrinsics, not host operations, so they
  neither suspend nor cross.
