# Questions

## 002 Plan the core library methods batch

Answered by the planner, Dec 10, 2026. Update the plan files in `language/library-methods/` to match
(a small edit by whoever starts `lib/`; no new task needed).

1. **Join spelling.** **`parts.joined(with: sep)`.** One spelling, on the iterable, labeled; it
   reads left to right and needs no extra method on `String`. No `sep.join(parts)`.
2. **Checked overflow return.** **`Option`** (`checked_add` and friends return `Option<Int>`). An
   overflow has no useful payload, and `Option` composes with `or_throw` and `unwrap_or`.
3. **Field visibility.** **`pub` and private only** in `lib/05`, Rust-style: private means private
   to the declaring file. A package-visible tier is not in this stack; add it later only if a real
   case needs it.
4. **Iterator adapters.** **Language feature only in `lib/03`.** `lib/09` ships eager `map`,
   `filter`, `fold` and the rest returning `Vec` (or the same storage). Lazy `MapIter` and
   `FilterIter` types wait for a second batch.
5. **`unwrap` / `expect`.** **Keep `or_throw` only.** No trapping helpers; throwing with a typed
   error is the house style and `unwrap_or` covers defaults.
6. **Unordered collection equality and hash.** **`Equatable` for all nine collections now,
   including `HashMap` and `HashSet`** (equality is the same size and every entry present, which
   does not depend on order). **`Hashable` only for the ordered storages** (`Vec`, `Deque`,
   `LinkedList`, `IndexSet`, `IndexMap`, `TreeSet`, `TreeMap`) until a commutative hash mix exists.

## 007 Test attributes (`test/01`)

1. **`#![test::for(module)]` spelling.** Design wants `for`; the reserved-word diagnostic rejects even `attribute for`, and attribute paths cannot use `for` without a grammar change. This PR ships `#![test::companion(module)]` instead. Prefer keeping `companion`, renaming later when `for` is allowed, or a small grammar+diagnostic exemption in a follow-up?

Answer (planner, Dec 10): keep `#![test::companion(module)]`. Do not touch the grammar for it now. After the strings stack is on `main` we may allow `for` as an attribute path segment; until then docs say `companion`.

## 012 Requirements (`req/01`) ↔ 013 Library (`lib/01`) grammar

1. **Shared `trait_method` rule.** `req/01-syntax` adds `optional(field('requires', $.requires_clause))` after
   the effect clause on function / method / trait method / initializer. `lib/01-trait-defaults` changes the
   same `trait_method` terminator from a bare `;` to `choice(field('body', $.block), ';')`. Neither has
   merged yet. Whoever lands second should rebase and keep both: `requires` before constraints, then
   `choice(body, ';')`. Expected shape:

   ```js
   optional($._effect_clause), optional(field('requires', $.requires_clause)),
   optional(field('constraints', $.constraints)),
   choice(field('body', $.block), ';'),
   ```

   `req/01` is drafting first from `origin/main` `716afc6` without waiting on `lib/01`, per the task note.

## 018 Runtime performance gate

The four comparable CLI workloads are within 3% on the phase-3 tip. The tree runtime
rejects the prescribed tight `while` workload with exit 70. The VM completed all 30 runs
with a median of 2.26 seconds.

May we use the `fib(30)` comparison to judge compute performance and report the tight
loop as a VM-only measurement? The workspace suite mixes engine-specific tests, and the
phase-3 binary exposes the tree engine through CLI and snapshot entry points. The
VM-default release suite passed in 993.97 seconds, including compilation under shared host
load. For the workspace wall-time gate, is a historical
tree-default workspace run acceptable as a separate comparison, or should we add a
temporary same-revision benchmark selector for a comparable subset of runtime tests?

See [the task report](reports/018-remove-tree-interpreter.md) for the timings.

Decision, Dec 13. The user accepted the documented benchmark gaps and authorized phase 4.

## 018 Embedding parity scope

The inventory includes two scripts with check-only coverage. `load_config.nv::load`
uses `try_report` and passes a callable value to `map_err`. The live path of
`routes.nv::start` uses `defer`; its unused `label` helper also contains a lambda.
The full success-path parity check for these entries requires runtime features beyond the
current differential coverage. Should acceptance preserve their existing check-only
coverage and track execution separately, or expand 018 to cover the live runtime paths?

The direct probe confirmed the route failure matches before any host calls. For config loading,
the tree runtime calls `read_file` and `parse_config` before reporting unsupported
`try_report`; the VM reports unsupported `load` before invoking the host. The same probe
confirmed that the VM completes the empty line stream, while the tree runtime stops after
`open_lines`.

Decision, Dec 13. The user accepted the documented embedding differences for phase 4.

Phase 6 follow-up, Dec 14. `load_config` and `count_lines` have passing embedding
execution tests. The `routes` entry has the same pre-execution failure in the original
comparison. Its deferred cleanup and other unsupported runtime forms remain outside
that comparison.

## 018 Compile-time analysis performance

The first paired run measured 329.90 ms before the compiler cutover and 398.97 ms after it
for the 8,000-function cold check. The existing absolute guard rejected both runs. The
separate five-sample plain and interpolation medians were within 3 percent in that pair.
A later matched CPU-pinned comparison put the corrected head 3.13 percent faster than
the pre-cutover head, within the relative budget. The exact official command on the
corrected head recorded 383.58 ms and exited 101 at its approximately 286 ms guard. See
[the task report](reports/018-remove-tree-interpreter.md).
