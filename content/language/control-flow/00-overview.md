# Control flow in Nieve: overview

A proposal for how Nieve branches, matches, loops, jumps, cleans up, iterates, and mutates, at the
scope of Swift's control flow chapter, patterns included. It is a design, not an implementation,
and it does not change the language yet. Every topic below ships in this batch.

Written against `main` at `588bfe5`, where stacks 01 to 08 (enums, function types, methods,
lambdas, `Never` and `throw`, `Option` / `Result` / `try` / `Report`, pipelines, and partial
application) have landed. Sources: `docs/reference/syntax/`, the design notes in `docs/`, the site
guides on the `guides/*` branches, the bundled `nv` package in `crates/nieve_core_lib/nv/src/`,
`examples/`, and `crates/tree-sitter-nieve/grammar.js`. `pattern-matching-syntax.md` is the earlier
draft and is kept as a record.

## Topics

- [01 match and patterns](01-match-and-patterns.md): `match`, call-shaped patterns, guards, `as`,
  `..`, path patterns.
- [02 conditional binding](02-conditional-binding.md): `else if`, `if let`, `let else`, irrefutable
  `let`, `while let`.
- [03 type tests and unions](03-type-tests-and-unions.md): `is<T>`, narrowing, `contract::implies`,
  `match` on unions.
- [04 loops and jumps](04-loops-and-jumps.md): `for`, `while`, `break`, `continue`, loop labels.
- [05 return, give, calls in place](05-return-give-and-calls-in-place.md): `return`, `give`,
  `contract::calls_in_place`.
- [06 defer](06-defer.md): `defer`, `defer { exit -> }` with `Result<Unit, E>`.
- [07 iteration and effects in traits](07-iteration-and-effects-in-traits.md): traits, `Iterator`,
  `Iterable`, associated effects, `suspend`.
- [08 collections](08-collections.md): `Collection` / `List` / `Set` / `Map` traits, storage types,
  literals, migration.
- [09 mutation](09-mutation.md): `var self`, `label var name` parameters, `&`, exclusivity.
- [10 end-to-end](10-end-to-end.md): one script that uses all of the above.

Each file leads with snippets, then rules, repo notes, and a decisions log.

## How the topics depend on each other

```mermaid
graph TD
  T01[01 match and patterns]
  T02[02 conditional binding]
  T03[03 type tests and unions]
  T04[04 loops and jumps]
  T05[05 return, give, calls in place]
  T06[06 defer]
  T07[07 iteration and effects in traits]
  T08[08 collections]
  T09[09 mutation]
  T10[10 end-to-end]
  T01 --> T02
  T01 --> T03
  T05 --> T03
  T02 --> T04
  T07 --> T04
  T04 --> T05
  T01 --> T06
  T05 --> T06
  T09 --> T07
  T07 --> T08
  T03 --> T10
  T06 --> T10
  T08 --> T10
```

- `while let` (02) is the core of `for` (04), which needs `Iterator` (07), which needs `var self`
  (09).
- Jumps from lambdas (05) need loops (04), and the `contract::` attribute machinery (05) is shared
  with narrowing (03).
- `defer` (06) matches on its `exit` value (01) and runs on every jump (05).

## Shared conventions

- **Status words.** **Current** is in the shipped reference. **Decided** is confirmed for this
  batch. **Proposed** is a pick made here inside a decided direction. Nothing is postponed.
- **New keywords.** `match`, `for`, `in`, `while`, `break`, `continue`, `return`, `give`, `defer`,
  `trait`, `effect`, `effects`, `suspend`, `when`. `as` is already reserved inside imports. Each
  becomes invalid as an identifier.
- **Not keywords.** `is` is a prelude function, `is<T>(value)`. Loop labels are identifiers.
- **`()`** is the `Unit` value and pattern.
- **Jumps** (`return`, `give`, `break`, `continue`) are expressions of type `Never`, like
  `throw(...)`.
- **Statements that are not expressions** (`for`, `while`, `while let`, `defer`) end at `}` and
  take no `;`. Expressions used as statements (`if`, `match`) keep the trailing `;`.
- **Equality** is the `equals` operation from `nv::op`. Nieve has no `==`.
- **Diagnostics** use `nv::semantic::*` and, for contracts, `nv::contract::*`.

## PR stack

One stack, managed with `gh stack`, all PRs drafts, in a clean worktree of `main` (for example
`../nieve-control-flow`), not the current checkout. It depends only on stacks 01 to 08, which are
on `main`. Each PR keeps the per-item query shape (`item_ast`, `function_body`, `infer_body`,
`function_effects`, `file_diagnostics`) and adds no package-wide index. Each PR runs the crate
tests, `mise run nvim:test`, the site highlighter build where grammar changes, and `rumdl check`
on changed Markdown (MD013 at 100).

1. **`cf/01-keywords-and-unit`**: reserve the new keywords, add the `()` literal and pattern, and
   `else if`. Files: `grammar.js`, `crates/nieve_syntax`, highlights,
   `site/src/lib/nieve-highlight.ts`.
2. **`cf/02-patterns`**: pattern grammar (call-shaped constructors, `label:` shorthand, `..`,
   `as`, literals, `_`, path patterns), pattern HIR, field resolution and visibility,
   `pattern_shadows`, opaque `Report`.
3. **`cf/03-match`**: `match` expression with the `_if_condition` scrutinee, guards, arm typing,
   Maranget-style exhaustiveness, `non_exhaustive_match`, `unreachable_pattern`, hover and
   completions for variants and field labels in patterns.
4. **`cf/04-conditional-binding`**: `if let`, `else if let`, `let ... else` (`Never` check),
   irrefutable destructuring `let`, `refutable_pattern`.
5. **`cf/05-contract-attributes`**: compiler-known `#[contract::calls_in_place]` and
   `#[contract::implies]`, the verifier, contracts on function types, and the attributes on
   `try`, `try_report`, `Option.map`, `Result.map`, `Result.map_err`.
6. **`cf/06-type-tests-and-unions`**: `is<T>` and `not`, flow narrowing on stable places, struct
   patterns as type tests, union exhaustiveness, `type_test_unsupported`.
7. **`cf/07-loops-and-return`**: `while`, `while let`, `break`, `continue`, `label:` loops, and
   `return`, with their diagnostics.
8. **`cf/08-lambda-exits`**: `give`, and `return` / `break` / `continue` through lambdas passed to
   `calls_in_place` parameters (`jump_out_of_lambda`, `give_outside_lambda`).
9. **`cf/09-defer`**: `defer`, `defer { exit -> }`, exact `E` per registration point, LIFO
   lowering, `jump_out_of_defer`, `throw_out_of_defer`.
10. **`cf/10-mutation`**: `var self`, writable places, `label var name` parameters, mandatory
    `&`, exclusivity, modes in function types, `&$`, `pipeline_var_slot`, `var_capture_escapes`.
11. **`cf/11-traits-and-effects`**: `trait` declarations and impls, traits as types and bounds,
    `when`, `effects` clauses, `suspend`, associated effects, upper-bound checks, LSP `interface`
    tokens.
12. **`cf/12-iteration-and-for`**: `nv::iter` with `Iterator<T>` and `Iterable<T>`, the `for`
    desugaring, suspension legality, `NonSuspending` bounds.
13. **`cf/13-collections`**: `Collection` / `List` / `Set` / `Map` traits, the nine storage types,
    literal defaults (`Vec`, `IndexMap`, `IndexSet`), the `hash` operation, and the migration
    from today's `List` / `Map` / `Set` primitives in `nv::collections` and the prelude.
14. **`cf/14-docs-and-guides`**: reference pages (`match.md`, `loops.md`, `defer.md`,
    `traits.md`, `mutation.md`, and updates to `overview.md`, `let.md`, `parameter.md`,
    `collection.md`, `generics.md`, `operations.md`, `pipeline.md`, `meta.json`); rewrite
    `docs/errors.md` §2 and the `docs/callables.md` non-goals row, which call pattern matching out
    of scope; update `docs/contracts.md` (now landed, `nv::contract::*` codes, attribute
    arguments), `docs/bindings.md` §9 (mutation, reference passing, escaping closures,
    destructuring), `docs/effects.md`, and `docs/operations.md` §6; rewrite the `=>` and `loop`
    sketches in `docs/errors.md`, `docs/embedding.md`, and `docs/resources.md`; add site guides
    for matching, loops, and collections in `site/content/guides/`.

Acceptance: every snippet in these files checks, except the ones written to show a diagnostic,
which report the code shown. The end-to-end script in [10](10-end-to-end.md) checks against its
host package.

## Conflicts with the repo docs

- `docs/errors.md` §2 and `docs/callables.md` say pattern matching is out of scope, and the design
  sketches use `=>` arms and `loop` (`docs/errors.md`, `docs/embedding.md`, `docs/resources.md`).
- `docs/contracts.md` is a design sketch with an unresolved attribute quotation mechanism and a
  `contract.invocation_count` code. It also relies on `let x: Int;` with no initializer,
  `variadic lazy` parameters, `assert`, and `require`. None of those is in this batch.
- `docs/effects.md` calls the effect notation a candidate and keeps `suspend` inferred. This batch
  makes `effects`, `suspend`, and associated effects real syntax, without `effect E` generic
  parameters.
- `docs/operations.md` §6 sketches `Iterable` with `type Item` and an `iterate` operation; this
  batch uses `Iterable<T>` with an `iterator()` method.
- `docs/reference/syntax/collection.md` says trait declarations and user bounds are design work,
  and that element and entry initializers default to `List` and `Map`. Both change.
- The task text writes the guard as `if x == ceiling`, but Nieve has no `==`; the files use
  `equals(x, ceiling)`.
- The task text gives `swap<T>(var _ a: T, var _ b: T)` and also the rule `label var name: Type`.
  The files follow the rule (`_ var a`); see [09](09-mutation.md#repo-notes).
- The task text names `with` as a calls-in-place function. No `with` exists in the repo.
- The grammar has no `()` expression; `.Ok(())` needs one, so this batch adds it.

## Decisions log

Each file ends with a full log. Counts and the main Proposed picks:

- [01](01-match-and-patterns.md#decisions-log): 13 decided items. Proposed: diagnostic names; path
  patterns compare with `equals`.
- [02](02-conditional-binding.md#decisions-log): 5 decided items. Proposed: `else if let`; no
  annotation or `var` on a destructuring `let`.
- [03](03-type-tests-and-unions.md#decisions-log): 5 decided items. Proposed: leading dot in unions;
  `is<T>` in `nv::control`; `var` narrowing.
- [04](04-loops-and-jumps.md#decisions-log): 4 decided items. Proposed: label spelling `outer: for`;
  no `;` after loops; no `loop`.
- [05](05-return-give-and-calls-in-place.md#decisions-log): 5 decided items. Proposed: `return`
  alone is `Unit`; bundled `.AtMostOnce` contracts.
- [06](06-defer.md#decisions-log): 6 decided items. Proposed: `give` arrives as `.Ok(())`; `()`
  literal; frontend-only cancellation.
- [07](07-iteration-and-effects-in-traits.md#decisions-log): 9 decided items. Proposed: `trait`
  syntax; `effect Next = ;`; labeled effect arguments on trait types.
- [08](08-collections.md#decisions-log): 7 decided items. Proposed: trait prefix picks default
  storage; `when T: equals`; `hash`.
- [09](09-mutation.md#decisions-log): 7 decided items. Proposed: `_ var a`; disjoint fields;
  `Type::method(&value)`.
