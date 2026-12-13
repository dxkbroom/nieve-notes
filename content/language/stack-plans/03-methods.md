# Stack 03: Methods

## Goal

Inherent methods and associated functions are declared in separate
`impl` blocks. They are called as `x.method()` and `Type::method(x)`.
Free functions cannot be called with a dot. UFCS was considered and
rejected, not deferred.

## Depends on

Nothing strictly. Grammar can start in wave 1 with 01 and 02. Tests
that put methods on enums need stack 01 to have landed (or this stack
rebases onto it). Struct methods do not need 01.

## Can run alongside

04 Lambdas (once 02 has landed for 04). Do not wait on pipelines;
`$$.method()` stages are stack 07.

## Current tree (main `492115b`)

There are no inherent methods. `impl` today is only:

- operation conformance:
  `impl<T> nv::op::get for List<T> { function get(self, ...) ... }`
  (`operation_impl` in `grammar.js`,
  `crates/nieve_core_lib/nv/src/collections.nv`,
  `docs/reference/syntax/operations.md`)
- collection impls: `impl List for ...` (`collection_impl`)

Bare `self` already exists on `operation_function`. Calls go through
the operation name or a pipeline, not `values.get(at: 0)` as a method.

`field_expression` is field access only (`base.name`).
`call_expression` callees are an identifier, a `qualified_name`, or
`Self`. So `user.name` parses, and `user.display_name()` does not.

`Type::name(...)` already works for qualified calls, which is the
shape associated functions and `Type::method(x)` will use.

## Decisions

- Enum and struct declarations stay bags of variants, fields, and
  initializers. Methods go in a separate `impl Type { ... }` (or
  `impl<T> Option<T> { ... }`).
- Any number of inherent `impl` blocks is allowed, in any module of
  the type's own package, and not from outside that package. A script
  cannot add methods to `Option`.
- Bare `self` is the receiver. No `self: Self` and no `static`
  keyword. A function without `self` is an associated function, called
  as `User::new("snow")`.
- `user.display_name()` and `User::display_name(user)` are the same
  inherent method.
- Only a type's own methods use the dot. `user.label("guest")` is
  `nv::semantic::unknown_method` when `label` is a free function.
- Extensions are how more dot members would be added later. They are
  out of scope. Do not describe UFCS as deferred; it was considered
  and rejected.

See `errors-stack-syntax.md` §4.

## Per-item AST

Grammar, AST, and highlights can start now. Recording impls and
resolving `x.method()` touch `item_tree`, `item_ast`, `module_scope`,
and `infer_body`. Keep lookups per-name; do not scan a package-wide
method table from every body. Use a clean worktree of `main`, and
rebase onto 01 and the latency stack as needed. See `00-overview.md`.

## PR stack

### 1. Parse inherent `impl` and method calls

- **Scope.** Add inherent `impl Type { function ... }` to the grammar,
  distinct from `operation_impl` and `collection_impl` (no `for`).
  Allow type parameters, several functions, bare `self`, and
  associated functions. Parse `value.method(args)` as a call whose
  callee is a field projection, including labels and type arguments
  (`value.map<String>(...)`). Keep `value.method` as field access.
- **Files.** `crates/tree-sitter-nieve/grammar.js` and generated
  parser files, `crates/nieve_syntax/src/ast.rs`,
  `crates/nieve_syntax/src/ast/lower.rs`,
  `crates/nieve_syntax/src/highlight.rs`,
  `editors/nvim/queries/nieve/highlights.scm`.
- **Tests.** Parse, lower, reparse, recovery; conflict cases against
  `impl Op for Type`.
- **Docs.** Wait for PR 4.

### 2. `item_tree` and inherent-method queries

- **Scope.** Lower inherent impls into `item_ast` / `item_tree`. Expose
  methods and associated functions through a per-type query (attach to
  `struct_data` / `enum_data`, or a sibling query). Enforce the
  placement rule: same package as the type, any module; reject impls
  of a type from another package.
- **Files.** `crates/nieve_analysis/src/db/items.rs`,
  `crates/nieve_analysis/src/db/signatures.rs`,
  `crates/nieve_analysis/src/db/lookup.rs`,
  `crates/nieve_analysis/src/semantic/signature.rs`.
- **Tests.** `signature_tests.rs` and `scope_tests.rs`: methods are
  visible; an impl in another package is an error; adding an unrelated
  impl does not re-run bodies that never use that type.
- **Docs.** None required.

### 3. Resolve dot calls and qualified method calls

- **Scope.** `value.method(...)` looks up an inherent method on the
  type of `value`. `Type::method(value)` is the same method. Effects
  and `throws` attach as they do for a function. Diagnose: unknown
  method (including a free function used with a dot), a field used
  with `()`, and a method used without `()` (or, if function values
  from stack 02 have landed, allow a method reference with an
  expected function type). `self` in a method body is the receiver.
- **Files.** `crates/nieve_analysis/src/semantic/resolve.rs`,
  `crates/nieve_analysis/src/semantic/inference.rs`,
  `crates/nieve_analysis/src/db/bodies.rs`, IDE completion and
  signature help (`db/ide.rs`, `crates/nieve_analysis/src/syntax/`).
- **Tests.** The snippets in `errors-stack-syntax.md` §4, plus the
  diagnostics for `user.unknown()` and `user.label("guest")`.
  `ide_tests.rs` for hover, completion, and signature help.
- **Docs.** Wait for PR 4.

### 4. Docs

- **Scope.** Document inherent impls and the UFCS decision. When
  updating `docs/callables.md`, say UFCS was considered and rejected,
  and that extensions are the future way to add dot members, not that
  UFCS is deferred.
- **Files.** New `docs/reference/syntax` page for `impl` / methods;
  updates to `docs/callables.md` §7–§8,
  `docs/reference/syntax/operations.md` (contrast operation `impl`
  with inherent `impl`), `docs/reference/syntax/overview.md`,
  `docs/architecture.md` if the query graph changes.
- **Tests.** `rumdl check`.
- **Acceptance for the stack.** `user.display_name()`,
  `User::display_name(user)`, and `User::new("snow")` type-check;
  `user.label("guest")` is `unknown_method`. Checks in
  `00-overview.md` pass.

## Out of scope

UFCS, extension declarations, receiver lambdas, cascades, scope
functions, `Option` / `Result` methods (stack 06), pipeline method
stages (`|> $$.method()`, stack 07).

## Rules

Draft PRs with `gh stack`. Work on the user's machine, in a clean
worktree of `main`. No cloud agents. No personal names in docs, code,
commits, or PR text. `cargo fmt`, `clippy -D warnings`, workspace
tests, `mise run nvim:test`, and `rumdl check` (MD013 at 100) must
pass. See `00-overview.md`.
