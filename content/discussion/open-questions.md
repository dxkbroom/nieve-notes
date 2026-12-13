---
title: Open questions
summary: The questions that still need the user, the ones now answered by recommendations, and the smaller design points left for later.
status: living
order: 20
updated: 2026-12-13
---

## Open items (Dec 13)

None of these is a design question waiting on the owner; they are follow-ups from the overnight merges.

- **Flaky fusevm test.** `v0_12_2_apis::request_halt_after_pipeline_begin_before_subshell_end_host`
  fails in about 2 of 8 runs, and when it fails it poisons a shared mutex so about 1,468 other tests
  in the same binary fail with it. Cursor is fixing it as part of task 009.
- **`large_file_report` calibration.** The latency test fails on `main` (about 320 ms against a hard
  limit of about 286 ms). Recalibrate or make it relative, and re-measure the cold check quietly now
  that the library and requirements stacks are on `main`.
- **Tasks for `req/05` and later** are not written yet. Their scope follows the
  [requirements](/notes/requirements#pr-stack) plan; the planner writes them.

## Questions for the user

These need a preference or a call outside the design itself. All of them are answered or deferred.

### Q1. Upstreaming to FuseVM

**Answered: keep a fork.** Nieve keeps its own fork of FuseVM, starting from 0.26.7, and the fuel
op (and anything else the JIT has to see) lands there. D2 is updated.

### Q2. Names for the concurrency API

**Answered: option B** (D25). `tasks { }`, `supervised { }`, `spawn { }` returning `Task<T, E>`, and the
scope requirement `task_scope`. The notes ([Async](/notes/async-concurrency),
[Requirements](/notes/requirements), [Shell language](/notes/shell-language)) use these names now.
The options considered, kept as the reasoning trail; Kotlin's names are what
`docs/architecture.md` and `docs/requirements.md` still say, and what luastd uses. The same fan-out in
each option:

**A. Kotlin (current proposal).** Familiar from luastd; two verbs and two handle types.

```nieve title=a_kotlin.nv
coroutine_scope {
    let user = async { fetch_user(id) };          // Deferred<User, HttpError>
    launch { log("fetching \(id)") };             // Job
    supervisor_scope { launch { warm_cache() } };
    user.await()
}
```

**B. Tasks (chosen).** One verb, one handle: `spawn` returns `Task<T, E>`; a fire-and-forget
task is just `Task<Unit, E>`. The scope reads as what it holds.

```nieve title=b_tasks.nv
tasks {
    let user = spawn { fetch_user(id) };          // Task<User, HttpError>
    spawn { log("fetching \(id)") };              // Task<Unit, Never>
    supervised { spawn { warm_cache() } };
    user.await()
}
```

**C. Swift-style task groups.** Explicit group value; more ceremony, no requirement needed for
the group itself.

```nieve title=c_groups.nv
task_group { group ->
    let user = group.add { fetch_user(id) };
    group.add { log("fetching \(id)") };
    user.await()
}
```

**D. Go-style `go`.** Shortest, but reads as unstructured spawning, which Nieve forbids.

```nieve title=d_go.nv
tasks {
    let user = go { fetch_user(id) };
    go { log("fetching \(id)") };
    user.await()
}
```

| Role | A (Kotlin) | **B (chosen)** | C | D |
| --- | --- | --- | --- | --- |
| scope helper | `coroutine_scope` | `tasks` | `task_group` | `tasks` |
| supervisor scope | `supervisor_scope` | `supervised` | `task_group(supervised: true)` | `supervised` |
| start a child | `launch` / `async` | `spawn` | `group.add` | `go` |
| handle | `Job` / `Deferred<T, E>` | `Task<T, E>` | `Task<T, E>` | `Task<T, E>` |
| scope requirement | `coroutine_scope` | `task_scope` | none (explicit value) | `task_scope` |

**Why B.** It halves the vocabulary, "task" is already the word these notes use (D14,
the scheduler, `Cause::Cancelled`), and nothing is lost: Kotlin needs two verbs because `Job` and
`Deferred` differ, while `Task<Unit, E>` covers both. A plain `scope` was considered and dropped:
`scope` is already the `nv::lang::scope` namespace of `scope::import`, and
`docs/requirements.md` asks for no public bare `scope` requirement. The trade-off of one verb is
that discarding a `Task<User, …>` no longer signals "I meant fire-and-forget"; a lint
(`unused_task_value`) flags a discarded task whose `T` is not `Unit`. The requirement names in
[Requirements](/notes/requirements#names) use the chosen names.

### Q3. How the prompt tells Nieve from a command line

**Deferred with the shell.** This is a shell-only question and `nieve sh` is not scheduled ([Ship plan](/notes/ship-plan)).

The proposal: a line is Nieve when it starts with a keyword, `(`, or a session binding followed by
`(`, `.` or `|>`; anything else is a command line; `:` and `!` force either. The alternative is an
always-explicit marker for one of the two. See [Shell language](/notes/shell-language#the-prompt-two-modes-one-language).

### Q4. Default trust for local scripts

**Answered: trust on first run by source hash** (accepted). A change that widens the declared
grants asks again. `nieve.jsonc` can only set ceilings and the trust mode; the trust store stays
per user ([nieve.jsonc](/notes/nieve-json#grants-and-trust)).

### Q5. Is `nieve sh` meant to become the login shell?

**Answered: yes**, with syntax highlighting, completion and language-server features built in.
See [As the login shell](/notes/shell-language#as-the-login-shell).

### Q6. A `Cause::Denied` variant

**Answered: accepted** (D9). Denial is a policy failure, a new `Cause::Denied` variant that `try` does not catch. It lands in `host/07-grants`. See [Ship plan](/notes/ship-plan#decisions-on-the-remaining-questions).

The question as asked:


D9 classifies a grant denial as a policy failure. That adds a variant to the `Cause` sketch in
`docs/errors.md` §11. Acceptable, or should denial ride on `Defect` with a kind?

### Q7. Integer overflow

**Answered: trap by default** (a defect), with explicit `wrapping_*` and `checked_*` operations for the other behaviors.

The question as asked:


D5 settles representation, but the arithmetic contract is still open in `docs/numeric_types.md`.
The runtime can trap (a defect) or wrap by default, with explicit `wrapping_*`/`checked_*`
operations for the other. Trapping is the safer default and costs one check per operation on the
narrow types; on `Int64` it costs an overflow-flag branch.

### Q8. Explicit requires on public functions

**Answered: a lint**, `public_requires_explicit`, off by default. Inference stays the rule.

The question as asked:


[Requirements](/notes/requirements#the-requires-clause) infers `requires` like `throws`. Should
exported functions be required to write it (a stable contract), or is a lint that a package can
turn on (`public_requires_explicit`, off by default) enough?

### Q9. Plugin lint rules from dependencies

**Answered: opt-in** through `lint.plugins`. A dependency's rules run only when listed.

The question as asked:


Lint rules written in Nieve run with no grants and no suspension, so a rule from a dependency
can't touch files or the network. Should `nieve lint` load the rules a dependency exports
automatically (opt-out), or only those listed in `lint.plugins` (opt-in, the proposal)?

## Answered by recommendations

Each of these now has a recommended answer in [Decisions](/notes/decisions); kept here for the
reasoning trail.

| Question | Answer |
| --- | --- |
| Is FuseVM a decision or a candidate? | D1: decided, behind a Nieve-owned seam |
| Upstream changes to FuseVM or keep everything Nieve-side? | D2: keep a fork with the fuel op (Q1 answered) |
| Should every host call suspend? | D3: yes; intrinsics stay synchronous |
| One live suspension, or many outstanding requests from day one? | D4: many |
| Monomorphization or dictionary passing? | D6: dictionaries first |
| How are numeric widths represented? | D5 (overflow policy is Q7) |
| Where do collections live? | D7: runtime-owned objects behind `Obj` handles |
| What does a snapshot promise? | D8 |
| How is denial classified? | D9: `Cause::Denied` (Q6 confirms) |
| Callback re-entrancy | D10: no |
| Parser footprint for embedders | D11: tree-sitter plus precompiled `.nvc` |
| Crash isolation | D12: later |
| Inline `module` blocks for CLI groups? | D19: no; a command tree is an enum (or a struct) in one file, splitting into files optional |
| Optional requirements in the first slice? | D26: no; mandatory only, optional consumption is a later section |
| Config file name? | D20: `nieve.jsonc` (JSONC), `nieve.json` accepted |
| Separate `analyze` command? | D21: no; analysis is the project tier of `nieve lint` |
| Host-driven pure calls: same API or simpler? | D13: `call_sync` for non-suspending entries |

## Smaller design points left for later

Not blocking, and not questions for the user:

- Syntax for pending effects in a contract (shared by `resource_scope` and `task_scope`).
- Optional requirements (`optional trace_span`) and the tracing use case behind them: see
  [Requirements, later](/notes/requirements#later-optional-consumption-not-proposed-now).
- A shorter `Duration` literal than `#:Duration<Millis>(250)`.
- User-defined `Hash` impls for collection keys (D7 starts with structural keys).
- Hot flows (`SharedFlow`, `StateFlow`) as a second batch; the editor example will want `StateFlow`.
- `FromArg` for user types, and how a type supplies its completion hint.
- How a projected spec names its dynamic completers so external `usage` shims can call them.
- Memory accounting for FuseVM-allocated values (strings, arrays) beside the Nieve heap.
- The fish completion bridge: worth it, or wait for specs to cover the tools that matter?
