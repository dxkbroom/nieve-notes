---
title: FuseVM
summary: How FuseVM 0.26.7 works (values, chunks, calls, extension ops, the park-and-resume pattern) and what Nieve would need from it.
status: research
order: 20
updated: 2026-12-10
---

> **Source.** There is no FuseVM checkout on the machine. The source read here is the published
> crate `fusevm 0.26.7` in `~/.cargo/registry/src/index.crates.io-*/fusevm-0.26.7/`, the version
> strykelang pins (`strykelang/Cargo.toml:181`, features `jit`, `jit-disk-cache`, `aot`, `ffi`)
> and zshrs pins with `rkyv-archive` added (`zshrs/Cargo.toml:198`). Paths below are relative to
> that crate. Upstream: [github.com/MenkeTechnologies/fusevm](https://github.com/MenkeTechnologies/fusevm).

## What it is

"Language-agnostic bytecode VM with fused superinstructions and a 3-tier Cranelift JIT"
(`Cargo.toml` description). Frontends compile to `fusevm::Op`, build a `Chunk` with
`ChunkBuilder`, and run it with `VM::run()` (`src/lib.rs:27-51`). Stryke, zshrs and awkrs are the
named frontends; the README also mentions elisprs and vimlrs ID spaces (README `0x06`).

All tiers share one definition of what an op means: `VM::exec_op`, "the single source of truth
for op semantics". The JIT and AOT only specialize the scalar subset and fall back or deopt to
`exec_op` for everything else (README `0x03`). The wasm build is interpreter-only (README `0x0B`).

## Chunks

`Chunk` (`src/chunk.rs:16-62`) holds `ops`, a `constants` pool, a `names` pool, a parallel
`lines` array, `sub_entries` (function name index to op index), `block_ranges`, nested
`sub_chunks`, a `source` name and two codegen flags. It derives serde `Serialize`/`Deserialize`
and optionally rkyv, so chunks can be cached on disk. Constant and name pools are `u16`-indexed;
`try_add_constant`/`try_add_name` report exhaustion instead of aliasing (README `0x0D`).

## Values

`Value` (`src/value.rs:26-71`) is a tagged enum:

| Variant | Notes |
| --- | --- |
| `Undef` | default; Nieve would never produce it |
| `Bool(bool)`, `Int(i64)`, `Float(f64)` | inline |
| `Str(Arc<String>)` | cheap clone |
| `Array(Arc<Vec<Value>>)` | value semantics with copy-on-write through `Arc::make_mut` |
| `Hash(HashMap<String, Value>)` | **string keys only**, mutated in place |
| `Status(i32)` | shell exit status |
| `Ref(Box<Value>)` | boxed value, not an alias to a slot |
| `NativeFn(u16)` | builtin id |
| `Obj(u32)` | opaque handle into a frontend-owned heap; identity-comparable |

`Value` derives serde too (`src/value.rs:16`).

## Execution state, calls and frames

The `VM` struct exposes `stack`, `frames`, `globals`, `ip` and `chunk` as public fields
(`src/vm.rs:131-143`). A `Frame` is `{ return_ip, stack_base, slots: Vec<Value>, entry_ip }`
(`src/vm.rs:101-120`) and derives only `Debug, Clone` (`src/vm.rs:100`).

Relevant ops (`src/op.rs`): `Call(u16 name, u8 argc)` and `Return`/`ReturnValue` (`:209-214`),
`PushFrame`/`PopFrame` (`:217-221`), `CallBuiltin(u16, u8)` (`:276-278`), `Extended(u16, u8)`
and `ExtendedWide(u16, usize)` (`:280-286`), `CallDynamic(u8)` for calling a function value whose
name index is on the stack (`:691-696`), and the concurrency ops `Go`, `ChanMake`, `ChanSend`,
`ChanRecv`, `ChanRecvOk`, `ChanClose`, `Select` (`:665-690`). The README counts 235 opcodes in 22
sections (README `0x05`).

I found **no closure-construction op and no try/catch/unwind op** in `src/op.rs`. Stryke's
try/catch (`TryPush`, `CatchReceive`) lives in stryke's own bytecode, not FuseVM
(`strykelang/strykelang/bytecode.rs:977-992`).

## Host mechanisms

FuseVM gives a frontend several ways to run host code:

- **Builtins.** `register_builtin(id, handler)` with `BuiltinHandler = fn(&mut VM, u8) -> Value`,
  a plain function pointer with no captured state (`src/vm.rs:128`, `:946-953`).
- **Extension ops.** `set_extension_handler` with `Box<dyn FnMut(&mut VM, u16, u8) + Send>`
  (`src/vm.rs:124-126`, `:935-943`). Each frontend owns an ID block. Stryke learned the hard way
  that the JIT's extension registry is process-global and keyed only by the raw `u16`, so ID
  blocks must stay disjoint (`strykelang/fusevm_native.rs:29-48`).
- **Host traits.** `ShellHost` and `AwkHost` for shell and awk operations (README `0x06`).
- **Hooks.** Output sink, input source, strict-undef hook, numeric hooks and slot names
  (README `0x0B`, `0x0D`).

All of these run **synchronously inside the dispatch loop**: the host function returns before the
next op runs.

## Parking: how FuseVM suspends today

There is no general "suspend" op, but the cooperative scheduler uses a pattern that is exactly a
suspension point:

1. A concurrency op pops its operands, stores a request in `vm.sched` and sets `halted`
   (`src/vm.rs:3873-3910`).
2. `run()` returns `VMResult::Halted`. The driver reads the request with `take_sched()`
   (`src/vm.rs:923-925`).
3. The driver pushes the result onto `vm.stack` and calls `clear_halt()` (`src/vm.rs:930-932`,
   `src/sched.rs:189-264`).
4. The next `run()` continues from the current `ip`, past the op that parked. "No rewind, no
   re-execution" (README `0x0C`).

`request_halt()` is public (`src/vm.rs:985-987`), so an **extension handler can do the same thing**:
pop the arguments, record a host request in frontend state, call `vm.request_halt()` and return.
Nieve could implement Monty-style host calls without forking FuseVM.

The scheduler runs each goroutine as its own `VM` sharing the chunk; it is single-threaded and
cooperative, yields only at channel operations and completion, and reports a deadlock when every
goroutine is blocked (README `0x0C`, `src/sched.rs:35-60`). That maps well onto Nieve's preferred
"cooperative single-threaded guest execution with independently suspendable tasks"
(`nieve docs/embedding.md:147-152`).

## Results and errors

`VMResult` is `Ok(Value) | Halted | Error(String)` (`src/vm.rs:293-299`). Errors are strings.
There is no structured exception value and no catch mechanism in the VM.

## Budgets, interruption, snapshots

- **No instruction budget.** I found no fuel, step limit, interrupt flag or cancellation token in
  `src/vm.rs` (searched for fuel, budget, interrupt, cancel, AtomicBool). The only way to stop a
  running chunk from outside is not to give it more turns.
- **No memory accounting.**
- **Snapshots are possible but not provided.** `Chunk` and `Value` serialize; the VM's state
  fields are public; but `Frame` does not derive serde and the VM holds closures (handlers, hosts,
  sinks) that cannot be serialized. A frontend can mirror `stack + frames + globals + ip` plus its
  own `Obj` heap.
- **JIT and parking.** The tracing JIT aborts recording on scheduling ops (`src/vm.rs:1885`);
  the interpreter is the specification.
- **Reuse.** `VMPool` recycles VMs and keeps allocations (`src/vm.rs:4957-4995`); `reset` keeps
  handlers and the builtin table (`src/vm.rs:860-905`).

## How strykelang uses it

Strykelang is a Perl 5 interpreter. It has its own compiler (`strykelang/compiler.rs`, about
11.5k lines), its own bytecode (`bytecode.rs`) and its own VM (`vm.rs`). It is migrating to
FuseVM in phases:

- `fusevm_bridge.rs` offloads eligible numeric segments to FuseVM (`fusevm_bridge.rs:1-17`).
- `fusevm_native.rs` lowers whole programs to FuseVM, opt-in through `STRYKE_FUSEVM_ONLY`, and
  aborts to stryke's own VM on any op it does not cover yet (`fusevm_native.rs:1-18`). As of
  "Phase 37", 126 of 362 stryke ops have native lowering (`FUSEVM_MIGRATION_CHECKLIST.md:6-10`).
- Embedding is run-to-completion: `stryke::embed::run_program(src, input) -> Result<String, String>`
  runs a whole program on its own thread with captured stdout (`embed.rs:1-47`), and
  `hosted.rs` turns `exit` into an unwind so a host process survives (`hosted.rs:1-19`).

So stryke is an example of *lowering a mature bytecode onto FuseVM*, not of suspend/resume
embedding.

## Fit for Nieve

| Nieve needs | FuseVM 0.26.7 | Approach |
| --- | --- | --- |
| Structs, enums | `Array` (COW), `Obj` handles | Struct = array of fields; enum = array `[tag, fields…]`; value semantics match `bindings.md:262-263` |
| `Int8…Int128`, `UInt*`, `Float32` | `Int(i64)`, `Float(f64)` only | Extension ops for other widths; `Int128` via `Obj` or a pair; numeric hooks for overflow |
| Maps with non-string keys | `Hash` keys are `String` | Implement `HashMap`/`TreeMap`/`IndexMap` in a Nieve-owned heap behind `Obj`, or in Nieve itself |
| Closures | `CallDynamic` calls by name index; no capture op | Closure = array `[fn_name_idx, captures…]`, environment passed as first argument |
| Typed errors | `Error(String)` only | Error edges in the IR: return a tagged result and branch (no VM unwinding) |
| `var` parameters | no slot aliasing (`Ref` boxes a copy) | Copy-in/copy-out: extra return values |
| Host calls that suspend | park pattern via `request_halt` | `ExtendedWide(NV_HOST_CALL, descriptor)` handler parks |
| Instruction budget | none | Compiler-inserted fuel check at loop back-edges and function entry, as an extension op that parks with a `Budget` event |
| Tasks | `Scheduler`, one VM per goroutine | Either reuse `sched` or write a Nieve scheduler over the same parking pattern |
| Snapshots | serializable chunk and values | Nieve-owned snapshot struct; handlers re-installed on load |
| Compile-time evaluation | same VM, different handlers | No host-call handler installed means host calls fail at compile time |

The docs ask to "verify support or necessary extensions for independent continuations,
instruction budgets, multiple pending requests, task scheduling, lifecycle events and snapshots"
(`nieve docs/embedding.md:264-269`). From the source: independent continuations and task scheduling
exist in the `sched` shape, multiple pending requests are buildable on parking, and budgets,
lifecycle events and snapshots would be Nieve-side work or upstream changes.

## Unknowns

- Whether upstream FuseVM after 0.26.7 added budgets, structured errors or closures. I did not
  check the upstream repo.
- Whether a parked VM can sit across JIT tiers safely in every case. The scheduler relies on it,
  but Nieve would park far more often.
- Whether upstream would accept a fuel counter in `exec_op` as a feature, which would be cheaper
  than compiler-inserted checks.
