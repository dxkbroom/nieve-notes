# PR stacks for enums, callables, methods, and errors

To run all eight stacks with sub-agents, start from `ORCHESTRATOR.md`.

Plans an agent can pick up one stack at a time. Each later file in this
directory is self-contained. This overview is the map: dependencies,
what can run in parallel, shared rules, and the decisions that every
stack must follow.

Sources, on the box unless noted:

- `errors-stack-syntax.md` (syntax showcase; some "open" questions in
  it are now decided below)
- `stacks/callables-design-input.md` (the callables / lambdas /
  pipelines design pasted in chat; keep it as input, do not treat it as
  shipped docs)
- `per-item-ast-plan.md`
- the repo on the user's machine, read-only:
  `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve`
  (machine `b4a41beb-8e0a-4fbc-a77e-ccba4016ec71`)

Do not modify the Nieve repo while writing or revising these plans.

## Current tree

Update (Dec 13, 2026): all eight stacks below have since merged to `main` (their last PRs are
#84, #83, #88, #94, #85, #104, #98 and #109). The snapshot that
follows is from when the plans were written.

As of this writing, `main` is `492115b` (merge of
`stable-bodies/06-measure-cleanup`, after `incremental/11-cleanup`).
That is later than `a7a93b5`. The per-item AST plan in
`per-item-ast-plan.md` has already landed on `main` (the
`incremental/*` stack as #56, then `stable-bodies/*` as #63).

A follow-on latency stack is in progress on
`latency/01-assembly-probe` … `latency/03-file-model-shared-projection`.
The checkout above may be on that branch and may have a dirty worktree.
Do not use that worktree for these stacks. Start each stack from
current `main` in its own worktree, for example
`../nieve-enums`, `../nieve-function-types`. If the latency stack
lands first, rebase onto the new `main`.

Analysis already uses per-item queries. New resolver and inference work
must keep that shape: `item_ast`, `item_tree`, `function_signature`,
`struct_data` (and a new `enum_data` when enums exist), `module_scope`,
`items_named`, `function_body`, `infer_body`, `function_effects`,
`file_diagnostics`. Do not reintroduce a package-wide scope index on
the body path.

## Dependency graph

```mermaid
graph TD
  E[01 Enums]
  F[02 Function types]
  M[03 Methods]
  L[04 Lambdas]
  N[05 Never and throw]
  O[06 Option, Result, try, Report]
  P[07 Pipelines]
  C[08 Partial application and composition]
  E --> O
  F --> L
  L --> O
  M --> O
  N --> O
  F --> P
  M --> P
  L --> P
  F --> C
  L --> C
  P --> C
```

Rows below can run at the same time. A later row starts only after the
stacks it depends on have landed on `main` (or the later stack rebases
onto those branches).

1. **01 Enums, 02 Function types, 05 Never and throw.** No dependencies
   on each other. Grammar for 03 can start in this wave too.
2. **03 Methods, 04 Lambdas.** Methods need only the parser and
   resolver; enum-method tests wait for 01. Lambdas need 02.
3. **06 Outcome and errors, 07 Pipelines.** 06 needs 01, 03, 04, and
   05. 07 needs 02, 03, and 04.
4. **08 Partial application and composition.** Needs 02, 04, and 07.
   Hardest typing work; goes last.

Grammar, parser, highlights, and docs PRs can start in wave 1 even
while other incrementality work is in flight. PRs that change
`infer_body`, `resolve.rs`, `module_scope`, or other name lookup must
land after (or rebase onto) the per-item AST work, which is already on
`main`, and onto the latency stack if it has merged.

Stack 04 owns the dollar-sign token family (`$`, `$$`, `$0` / `$n`) in
the grammar, even though `$` and `$$` get their meaning in 07 and 08.
Do not invent a second lexer for those tokens in 07 or 08.

## Final decisions

Every stack follows these. The input design still writes `(Int) -> Int`
in places and still lists UFCS as deferred in §13; those passages are
superseded.

- Function types use the full word `function`, with labels as part of
  the type and defaults not part of the type:
  `function(to name: String) -> String throws E`. There is no short
  `(Int) -> Int` form. When docs are touched, rewrite those examples.
  How requirements are written in a function type is still open; do not
  specify or implement it.
- Enums use commas, including a trailing comma, like today's structs.
  Variants may be a unit, a single positional payload, or a Rust-style
  named-field payload: `Moved { x: Int, y: Int }`. Construction of a
  named-field variant uses labeled calls, like structs:
  `.Moved(x: 0, y: 0)` / `Event::Moved(x: 0, y: 0)`.
- Contextual shorthand `.Some(x)` / `.None` is used when the expected
  type is known. Otherwise write `Option::Some(x)` /
  `Option::None` (no parentheses on a unit variant).
- Methods live only in separate `impl` blocks. Enum and struct
  declarations hold only variants, fields, and initializers. Any number
  of inherent `impl` blocks is allowed, in any module of the type's own
  package, and not from outside that package.
- The receiver is bare `self`. Calls are `x.method()` and
  `Type::method(x)`. Only a type's own methods use the dot.
- UFCS was considered and rejected, not deferred. Free functions cannot
  be called with a dot. Extensions are the future way to add more dot
  members, and are out of scope for these stacks.
- Dollar-sign family: `$` is a partial-application hole, `$$` is the
  pipeline topic, `$0` / `$n` are implicit lambda parameters. Today's
  pipeline placeholder `_` is replaced by `$$`.
- Lambdas: implicit `{ $0 }`, explicit `{ a, b -> }`, no mixing in one
  lambda, and trailing lambdas. `try(action)` stays one function;
  `try { }` is just a trailing lambda.
- `throws A | B` and union type aliases are writable. `deferred T`
  stays an internal convention, not user-facing syntax.
- `or_throw(error)` exists on `Option`; `or_throw()` exists on
  `Result`. `Report` lives in `nv::outcome` and is in the prelude.
- Variance, pattern matching, `match`, and destructuring are out of
  scope. `pipe()` and `flow()` wait until variadic generics exist.

## Shared rules for every stack

- Work directly in a checkout on the user's machine. No cloud agents,
  and no clones elsewhere.
- Open draft PRs and manage them with `gh stack`. Do not include any
  personal name in docs, code, commits, or PR text.
- Each branch must pass `cargo fmt --check`,
  `cargo clippy --locked --workspace --all-targets -- -D warnings`,
  `cargo test --workspace`, `mise run nvim:test`, and `rumdl check`.
  Markdown uses rumdl MD013 at 100 characters, with reflow, and
  `code-blocks = false` (`rumdl.toml`). Run `rumdl fmt` on docs you
  touch.
- Correctness and performance matter; byte-identical output does not.
  When output changes, show before and after and the reason.
- New analysis must go through the per-item queries listed above.
  Hover, definition, completion, and signature help stay on
  `Snapshot` (`crates/nieve_session/src/ide.rs`,
  `crates/nieve_lsp/src`, `crates/nieve_analysis/src/db/ide.rs`).
- Tests typically land in `crates/nieve_syntax` (parse, lower, reparse,
  recovery), `crates/nieve_session` (`signature_tests.rs`,
  `effect_tests.rs`, `diagnostics_tests.rs`, `ide_tests.rs`,
  `corpus_tests.rs`), and
  `crates/nieve_analysis/src/semantic/construction_tests.rs`. Update
  corpus snapshots under `crates/nieve_session/src/snapshots` when
  behavior changes, and say why.
- After a grammar change, rebuild the tree-sitter parser and keep
  `editors/nvim/queries/nieve/highlights.scm` and
  `crates/nieve_syntax/src/highlight.rs` in sync. `mise run nvim:test`
  covers the editor smoke test.

## Plan files

| File | Stack |
| ---- | ----- |
| `01-enums.md` | Enum declarations, variants, construction, `.Some` |
| `02-function-types.md` | `function(...)` types, labels, values, unions |
| `03-methods.md` | Inherent `impl`, `self`, dot calls |
| `04-lambdas.md` | `$0`, explicit params, trailing lambdas |
| `05-never-throw.md` | `Never` in expressions, throw polish |
| `06-outcome-errors.md` | Option, Result, `try`, `Report` |
| `07-pipelines.md` | `|>` with `$$`, insertion, bare stages |
| `08-partial-application-composition.md` | `$` holes and `>>` |

`callables-design-input.md` is the pasted design, not a stack plan.
