---
title: Decisions
summary: What is already decided in the Nieve docs, what was decided in this exploration, and the recommended answers to the open questions, waiting for review.
status: living
order: 10
updated: 2026-12-13
---

## Decided in this exploration

| Date | Decision |
| --- | --- |
| 2026-12-10 | The knowledge base for the runtime exploration lives outside the Nieve repo, in `runtime-kb/` beside the checkout (moved into `notes/` on Dec 13). |
| 2026-12-10 | The site uses TanStack Start (Solid), Solid 2, Tailwind, @subf/ui and @pierre/diffs, built with bun and Vite. Notes are markdown files in `content/`. |
| 2026-12-10 | Many of the open questions can be settled without the user; the recommendations below are the answers, pending review. |
| 2026-12-10 | **Q1: keep a fork of FuseVM** instead of upstreaming. The fuel op lives in the fork (D2). |
| 2026-12-10 | **Q4: trust local scripts on first run by source hash**; a change that widens grants asks again. |
| 2026-12-10 | **Q5: `nieve sh` is meant to become the login shell**, with highlighting, completion and language-server features built in. |
| 2026-12-10 | CLI groups must not need a new `module` keyword, and must not need several files either: a command tree is an enum in one file, splittable but never required (D19, revised). |
| 2026-12-10 | **Q2: concurrency names are option B**: `tasks { }`, `supervised { }`, `spawn { }` returning `Task<T, E>`, requirement `task_scope` (D25). |
| 2026-12-10 | Tool configuration lives in `nieve.jsonc` (JSONC, `nieve.json` also accepted) with a schema rendered by a `render:schema` mise task into `schema/` (D20). |
| 2026-12-10 | `nieve lint` is separate from `nieve check`, with Biome-style rule configuration and rules written in Nieve; a formatter, `nieve fmt`, is configured in `nieve.jsonc` too (D21-D23). |
| 2026-12-10 | Requirements are to be introduced now, starting with the scope requirements for concurrency and resources (D24). Optional requirements are not part of the first slice (D26). |
| 2026-12-10 | `nieve test` is added: attribute tests, Vitest-style output, pytest-style fixtures, a standard fixture set built on requirements and grants (D27, D28). |
| 2026-12-10 | **Ship plan**: everything designed ships except the shell, in the stacks and order of [Ship plan](/notes/ship-plan); the planner merges, Cursor works through `cursor-handoff/`. |
| 2026-12-10 | **Q6: `Cause::Denied` accepted** (D9). |
| 2026-12-10 | **Q7: integer overflow traps by default**, with explicit `wrapping_*` and `checked_*` operations. |
| 2026-12-10 | **Q8: `public_requires_explicit` is a lint, off by default.** |
| 2026-12-10 | **Q9: plugin lint rules from dependencies are opt-in** through `lint.plugins`. |
| 2026-12-10 | **Q3 and `nieve sh` are deferred**; the shell is not scheduled. |
| 2026-12-10 | The FuseVM fork is vendored as the workspace crate `crates/fusevm` from 0.26.7. |
| 2026-12-10 | **Library plan questions**: `joined(with:)`, `checked_*` returns `Option`, `pub`/private fields only, eager collection methods first, no `unwrap`/`expect`, `Equatable` for all collections and `Hashable` for ordered ones. |
| 2026-12-13 | **Merge the cold-check fix #179 on the worker's quiet measurement** (+0.7 percent against the pre-strings baseline, inside the 3 percent budget). The planner's own runs were too noisy to confirm it, so a quiet re-measure is a follow-up. |
| 2026-12-13 | **Keep both sides of the grammar overlap** between `req/01` and `lib/01` on the shared `trait_method` rule: `requires` before constraints, then `choice(body, ';')`, as proposed in the handoff questions. |
| 2026-12-13 | **Regenerate generated files once per stack**: after rebasing, the corpus snapshot and, where needed, the usage spec, the man page and the diagnostics reference go into one commit at the stack's tip. |
| 2026-12-13 | **All notes live in `notes/`**, its own git repo outside the Nieve repo; `cursor-handoff` and `runtime-kb` are symlinks into it. |

## Recommendations pending review

These answer the [open questions](/notes/open-questions). Each is a recommendation, **not yet
accepted**. Numbers are stable so other notes can cite them.

| # | Question | Recommendation | Reason |
| --- | --- | --- | --- |
| D1 | FuseVM: decision or candidate? | **Decided as the runtime target**, pinned to 0.26.7, behind a Nieve-owned seam: Nieve IR is ours, and only the last lowering stage and a thin `nieve_vm` crate know FuseVM. | It already has parking, a scheduler, serializable chunks and JIT tiers, and two shipping frontends (zshrs, strykelang); the IR keeps a way out. |
| D2 | Upstream to FuseVM or work around? | **Keep a Nieve fork of FuseVM** (answered, Q1), starting at 0.26.7. The fuel op goes into the fork; structured errors and closures stay Nieve-side. | Errors are IR edges and never need VM unwinding; closures are `Obj` records called through a trampoline; a fuel check in every loop must be visible to the JIT, and the fork lets it land without waiting on anyone. |
| D3 | Should every host call suspend? | **Yes.** Every host-package operation infers `suspend` and is authorized per request. Pure native helpers go in as trusted bundled intrinsics, never as "synchronous host functions". A host may answer immediately inside the same driver turn. | One model for authorization, snapshots and cancellation; immediate answers keep cheap operations cheap (a park and a resume, no event loop round trip). |
| D4 | One live suspension or many? | **Many outstanding requests from day one** in the protocol (request ids, `Pending` sets), with a single-threaded guest scheduler. A simple host may still answer one at a time. | Channels, `spawn` and streams need it; Monty had to add futures beside its single suspension, and retrofitting ids would break every host. |
| D5 | Numeric widths onto `i64`/`f64` | `Int`/`Int64` and `Float`/`Float64` map directly. `Int8`-`Int32` and `UInt8`-`UInt32` live in `Int(i64)` with a range check emitted after arithmetic. `UInt64` uses `i64` bits with unsigned extension ops. `Int128`/`UInt128` are boxed `Obj` values (slow path). `Float32` is stored as `f64` and rounded through `f32` after each operation. Lowering picks ops from static types. | The common types stay on FuseVM's fast and JIT-able path; the rare ones pay their own cost; results match each type's semantics exactly. Overflow traps by default, with explicit wrapping and checked operations (Q7, decided). |
| D6 | Monomorphization or dictionaries | **Dictionary passing first**, then monomorphize generic functions over numeric types where profiling shows a win. | Dictionaries fit tagged values and keep code size down; JIT tiers benefit most from specialized numeric loops. |
| D7 | Where do collections live? | `Vec` is FuseVM's `Array` (copy-on-write `Arc`). `HashMap`, sets, `TreeMap`, `IndexMap` and `Deque` are runtime-owned Rust objects behind `Obj` handles. v1 keys are types with structural (derived) `Eq` and `Hash`, hashed by the intrinsic over the value; user-defined `Hash` impls come later. | Native speed without calling back into the guest from an intrinsic (which D10 forbids). |
| D8 | What does a snapshot promise? | Same program hash and same host descriptor hash. Grants are not stored; the host re-supplies them on restore. Outstanding requests and resource handles are listed; on restore the host re-answers or fails each one. | A snapshot must not carry authority, and only the host knows whether an in-flight request can be replayed. |
| D9 | How is denial classified? | **A policy failure, `Cause::Denied`**, not a typed error and not a defect. `try` does not catch it. Guests that want to adapt call `sys::permissions.query(..)` first. | Putting `Denied` in every operation's `throws` would pollute every signature, and catching it invites silent fallbacks the docs reject. Needs a new `Cause` variant (Q6, accepted). |
| D10 | Callback re-entrancy | **No re-entry into a suspended execution.** A host that needs guest logic starts a separate execution of an exported function. | One stack per task, sane snapshots, no Lua-style `lua_callk` continuations. |
| D11 | Parser footprint for embedders | Accept tree-sitter for embedders that compile at run time; add **precompiled `.nvc` artifacts** (chunk, host descriptors, CLI spec) for embedders that ship fixed scripts. No pure-Rust parser for now. | The editor and analyzer need tree-sitter anyway; `.nvc` removes the parser from hosts that do not compile. |
| D12 | Crash isolation | **Not early.** In-process with fuel, memory and time limits first; a Monty-style subprocess pool later for untrusted code. | The request/response protocol is already serializable, so the pool can come without API changes. |
| D13 | Host-driven calls into guest code | `program.call_sync(entry, args)` for entry points whose inferred effects lack `suspend`; everything else uses the `Progress` loop. | The checker knows statically which entries cannot suspend. |
| D14 | Task model | Tasks are saved FuseVM stacks swapped into one `VM` (O(1)); the scheduler lives in the runtime; a per-task fuel slice gives preemption; cancellation zeroes the task's fuel. | No threads, no copying, cancellable CPU loops at no extra cost. [Async](/notes/async-concurrency#how-it-runs) |
| D15 | Where channels, select and flows live | In the guest runtime. Only IO and time reach the host; the clock is a host capability so tests can virtualize time. | Guest-only waits never cross the boundary. [Async](/notes/async-concurrency) |
| D16 | Host operation kinds | Call, resource and stream. Streams use credit-based pull and write-behind sinks; callback sources declare their overflow policy. Missing implementations fail at start. | Real backpressure, batched crossings, and day-one declarations that hosts implement as they can. [Host operations](/notes/host-operations) |
| D17 | Entry points and CLIs | The entry point's signature is the CLI; `nieve` projects a usage spec, parses with usage's parser and completes with usage's `complete-word` semantics. | One source for parsing, help and completion. [nieve run](/notes/nieve-run) |
| D18 | Shell commands | `Cmd "…"` is a typed interpolated literal that builds argv at compile time (one element per hole); the prompt has a Nieve mode and a small command-line mode; session state needs the `sys::shell` requirement. | No word splitting or injection, and the same values in scripts and at the prompt. [Shell language](/notes/shell-language) |
| D19 | CLI groups, revised | **A command tree is ordinary types in one file, usage-rs style**: a `#[cli::subcommands]` enum whose variants carry a `#[cli::args]` struct, inline fields or nothing; nesting is a `#[cli::subcommand]` field (`Option<E>` optional, bare `E` required); `#[cli::default]` on a variant; `#[cli::flatten]` and `#[cli::global]` for shared flags; dispatch is an exhaustive `match`. Splitting into files is optional (types are imported like any other); `#[cli::command]` functions stay as flat sugar. The earlier struct-group and module-file-plus-`mount` forms are dropped. | No new keyword, no required layout, and the checker already gives exhaustive dispatch and typo diagnostics; the whole tree checks today against a stub `cli` package. [nieve run](/notes/nieve-run#subcommands) |
| D20 | Project tool configuration | **`nieve.jsonc`** (JSON with comments and trailing commas; `nieve.json` also accepted and parsed the same, `.jsonc` wins if both exist) for lint, format, test, check levels, hosts, run ceilings, shell and LSP; `package.nv` keeps identity and dependencies. Schema generated by `render:schema` into `schema/` and referenced by `$schema`. | One file every tool and the JSON language server understand, without running the checker. [nieve.json](/notes/nieve-json) |
| D21 | check, lint, analyze | **Two commands**: `nieve check` (the compiler) and `nieve lint` (a superset: check plus rules). Analysis is the `project` tier of lint rules, not a third command. | Mago splits because its linter has no types; Nieve's checker already is the analyzer. [Lint and analyzers](/notes/lint-analyzers#verdict-check-lint-and-no-separate-analyze) |
| D22 | Lint rules written in Nieve | Rules are functions with a `diagnostic`, an options struct and `#[lint::rule]` naming what they visit; they run pure (no grants, no suspension, fuel-limited), report with safe or unsafe fixes, and their options project to JSON Schema. | Safe to load from dependencies; the schema and the CLI share one projection. [Lint and analyzers](/notes/lint-analyzers#rules-written-in-nieve) |
| D23 | Formatter | **`nieve fmt`**, CST plus a Wadler-style printer, few options (width, indent, line endings, trailing commas, import order) in `nieve.jsonc`, `#[fmt::skip]` for suppression. | One house style; layout never becomes a lint. [Formatter](/notes/formatter) |
| D24 | Introducing requirements | `requirement` declarations, inferred `requires` with explicit clauses as upper bounds, `provide(requirement, value) { }` first and `Context<R>` later, scope helpers providing `task_scope` and `resource_scope`, pending effects carried as `task_scope(E)`, host requirements carrying grants. **Mandatory requirements only** (D26). | Smallest slice that makes `spawn`, `using` and host grants checkable. [Requirements](/notes/requirements) |
| D25 | Concurrency names (Q2, **decided: option B**) | `tasks { }`, `supervised { }`, `spawn { }` returning `Task<T, E>`, requirement `task_scope`. `Task<Unit, E>` covers what `launch` did; `async`, `launch`, `Deferred` and `Job` are not names in Nieve. | Half the vocabulary; "task" is already the word for the scheduler's unit. [Open questions](/notes/open-questions#q2-names-for-the-concurrency-api) |
| D26 | Optional requirements | **Not in the first slice.** `requires logger, optional trace_span` and `optional(trace_span)` come from `docs/requirements.md` "Optional consumption" but nothing in the first slice needs them, and they cost grammar, inference and function-type rules. Parked in a "Later" section; adding them later breaks nothing. | The one motivating example is tracing, which the docs call provisional. [Requirements](/notes/requirements#later-optional-consumption-not-proposed-now) |
| D27 | `nieve test` | Tests are `#[test]` functions (inline or `*_test.nv`), no new keyword; files run in parallel, tests in declared order; timeouts are cancellation; Vitest-style reporters; `assert*` as compiler intrinsics with operand rendering, `check*` as soft assertions, snapshots with inline rewriting. | One attribute, one runner, and output people already read. [nieve test](/notes/nieve-test) |
| D28 | Fixtures | **pytest-style fixtures by parameter name**, checked statically, with test/file/package/session scopes, teardown through `resource_scope`, parametrization by `#[each]`; the standard fixtures (`capture`, `tmp`, `sandbox`, `env`, `cwd`, `stdin`, `clock`, `rng`, `procs`, `logs`, `cli`) **substitute requirements** per test, within test grants, by attenuation only. | Per-task requirement environments make parallel tests unable to interfere; grants cannot widen. [nieve test](/notes/nieve-test#fixtures) |

## Already decided in the Nieve docs

These are stated as the design baseline or preferred direction, with the doc's own hedges noted.

- **FuseVM is the execution foundation.** "Nieve should reuse its instruction and execution
  infrastructure rather than implement an independent VM" (`architecture.md:10-11`). D1 confirms it
  for the runtime.
- **Monty-style request/response boundary** is the preferred runtime boundary
  (`embedding.md:99-108`, `capabilities.md:3`).
- **Native resources stay host-owned.** No Rust objects, pointers, native closures or handles in
  the VM (`capabilities.md:28-36`).
- **Compile-time and runtime authority are separate** (`architecture.md:41-44`, `:132`).
- **Cooperative single-threaded guest first**, independently suspendable tasks, multiple
  outstanding host requests, no mandatory Tokio (`embedding.md:147-156`).
- **Semantic registration is independent of native dispatch** (`embedding.md:29-32`, `:268-269`).

## Earlier proposals, still waiting for a call

Each links to the note that argues it.

1. **Three lowering stages:** checked bodies → HIR → Nieve IR (CFG) → FuseVM chunk.
   ([Nieve IR](/notes/nieve-ir#proposal-three-lowering-stages))
2. **Typed errors as IR error edges**, not VM unwinding. FuseVM has no catch mechanism.
   ([Nieve IR](/notes/nieve-ir#stage-2-hir-to-nieve-ir))
3. **`var` parameters as copy-in/copy-out** at run time, the same rule as compile-time write-back.
4. **Dictionary passing for generics first**, monomorphize hot numeric code later (now D6).
5. **Compile-time evaluation runs Nieve IR on FuseVM** with no host-call handler, replacing the
   tree evaluator once stage 2 exists.
6. **Host calls park the VM** through an extension op and `request_halt()`; parking needs no change in the FuseVM fork (Q1).
   ([FuseVM](/notes/fusevm#parking-how-fusevm-suspends-today))
7. **Compiler-inserted fuel checks** at loop back-edges and function entry, which park with a
   resumable `Budget` event (now also the cancellation and preemption point, D14).
   ([Embedding API](/notes/embedding-api#limits))
8. **Every host-backed call is a suspension point**; bundled intrinsics are synchronous builtins
   (now D3). ([Host boundary](/notes/host-boundary#proposal-the-crossing-points))
9. **Host API in three layers:** `Engine`/`compile` (static), `start` with `Grants` and `Limits`
   (per execution), a `Progress` loop (per request). ([Embedding API](/notes/embedding-api#proposal-a-nieve-host-api))
10. **Snapshots only at suspension points**, with program identity, VM state, Nieve heap, pending
    request ids and spent budgets (D8 adds what restore promises).
