# Compiler magic removal: a 10-PR stack

This is a work brief for a coding agent. It turns the inventory in
[`00-compiler-magic.md`](00-compiler-magic.md) into a stack of at most ten draft pull requests.
Read this file first and `00` second. Every item id used here (G1, A6, P12, ...) is defined in
`00`, and each PR below names the ids it closes.

## Contents

- [Context](#context)
- [Rules](#rules)
- [Recorded decisions](#recorded-decisions)
- [Stack overview](#stack-overview)
- PR 1 to PR 10: one section each, in stack order
- [Open decisions](#open-decisions)
- [Kept items](#kept-items)
- [Coverage table](#coverage-table)
- [How to work](#how-to-work)

## Context

- **Repository:** `github.com/dxkbroom/nieve`. Read `AGENTS.md` at the root before anything else.
  It holds the crate layering rules, the salsa rules ("analysis never reads disk"), the corpus
  workflow and the documentation rules. They all apply.

- **Base:** `origin/main` at `a2fdc24` (checked on 2026-12-05). Fetch and re-check before you
  start. If `main` moved, rebase the stack base onto the new tip and re-read the changed files.

- **Source of truth:** `00-compiler-magic.md`, kept beside this file outside the repo. It lists 89
  items in eight groups, each with today's behaviour, its location, a verdict (keep, move or
  partial) and the features it needs (F1 to F9). Section 9 of `00` lists the substrate that must
  stay compiler-owned (S1 to S6).

- **Line numbers drift.** The citations in `00` were taken at `05c0333`. Since then upstream changed
  `resolve.rs`, `patterns.rs`, `coverage.rs`, `traits.rs`, `types.rs`, `records.rs`, `core.rs`,
  `grammar.js` and `collections.nv`. Find code by the function or rule name in `00`, not by line.

- **Already done upstream:** P5 (`Entry<K, V>` as a primitive) was removed in #138. `Entry` is now
  a library struct. PR 6 only adds a regression test for it.

- **Path shorthand** in this file follows `00`:

  | Short | Long |
  | --- | --- |
  | `syntax/` | `crates/nieve_syntax/src/` |
  | `analysis/` | `crates/nieve_analysis/src/` |
  | `sem/` | `crates/nieve_analysis/src/semantic/` |
  | `lsp/` | `crates/nieve_lsp/src/` |
  | `nv/` | `crates/nieve_core_lib/nv/src/` |
  | `grammar.js` | `crates/tree-sitter-nieve/grammar.js` |

- **Nothing executes Nieve code yet.** No backend runs the intrinsic hooks. Correctness here means
  the analyzer, the editor features and the docs agree with the declarations, and the corpus
  snapshot changes only where a PR says it does.

## Rules

1. **Stack and drafts.** Manage the stack with `gh stack`. Every PR is a draft. Never mark a PR
   ready, never merge, never push to `main`, never force-push a branch you did not create.
2. **No personal names** anywhere: code, comments, docs, commit messages, branch names, PR titles
   and PR descriptions.
3. **Correctness and performance are the goals.** Do not trade either for a smaller diff. Every PR
   that touches a salsa query or the resolver runs `mise run bench:incremental` before and after,
   and reports both numbers in its description.
4. **Every PR is green on its own.** `mise run build`, `mise run test` and `mise run lint` pass at
   every commit that ends a PR. A PR that moves a behaviour adds tests that pin the behaviour
   through the new declaration, and deletes the Rust table it replaced in the same PR.
5. **Docs move with the code, examples first.** Write or change the `examples/` files first, then
   bless the corpus snapshot, then update `docs/` and `docs/reference/`. Follow the documentation
   rules in `AGENTS.md`. A PR is not done while a doc still describes the old mechanism.
6. **No deferrals.** Every move or partial item is closed by one PR in this stack. Where a
   decision is open, take the recommended default from [Open decisions](#open-decisions), write
   it down in the PR description, and continue. Do not leave a `TODO` that names an item id.
7. **One source of truth per fact.** When a PR introduces a declaration, the Rust side reads it.
   It does not keep a copy of its name, signature or target list.
8. **Trust stays narrow.** Lang items, intrinsics and attributes with compiler meaning are
   accepted only from trusted packages (S6). A user package that declares one gets a diagnostic.

## Recorded decisions

These were decided before this brief. Treat them as fixed.

- Attributes are functions declared with the `attribute` keyword. They can be overloaded. All core
  attributes live in `nv::lang` (and its namespaces) with intrinsic bodies.
- Attribute arguments are compile-time constants only.
- An attribute value is a regular `nv` struct or enum value kept in a side table keyed by the
  declaration it is attached to. It is not stored in the AST.
- Attributes are reflectable. Retention has two levels: `.Compile` (the default) and `.Runtime`.
- Attribute targets follow the `AttributeTarget` enum in `docs/attributes.md`, extended with
  statement, match-arm and lambda targets. The exact spelling is an
  [open decision](#open-decisions).
- Derives are compile-time loops over `reflect::fields<T>()` inside a `#[derive::template]` impl.
  They are not token macros.
- `Equatable` and `Hashable` are traits. `equals` stays the operation you call. There is no
  separate `hash` operation.
- `Markdown` and `StringBuilder` become real types. `StringView` and `Buffer` are dropped.
- String interpolation is Swift-style, `\(expr, label: x)`, lowering to an `interpolate` operation
  on a builder.
- Type-prefixed literals (`Sql "..."`) work like `Set [..]`.
- Collections: traits say what a collection does, concrete types say how it is stored. `[..]`
  builds `Vec`, `[k: v]` builds `IndexMap`, `Set [..]` builds `IndexSet`.
- Generics use `<>`.

## Stack overview

| # | Branch | Title | Closes |
| --- | --- | --- | --- |
| 1 | `magic/01-lang-items` | Declare lang items and thin intrinsics | 11 |
| 2 | `magic/02-annotation-grammar` | One annotation grammar and declared attributes | 9 |
| 3 | `magic/03-entity-refs` | Typed entity references and declared scope attributes | 16 |
| 4 | `magic/04-const-eval` | Compile-time evaluator and literal callables | 7 |
| 5 | `magic/05-attribute-values` | Stored attribute values and reflection | 3 |
| 6 | `magic/06-generic-storages` | Generic storages, key-bound traits, Equatable and Hashable | 6 |
| 7 | `magic/07-derive` | Derive templates and bodyless impls | 2 |
| 8 | `magic/08-effect-callbacks` | Effect-polymorphic callbacks | 5 |
| 9 | `magic/09-one-impl-form` | One impl form | 2 |
| 10 | `magic/10-tooling-tables` | Generated tooling tables and typed diagnostic codes | 5 |

The 66 move and partial items add up to 66 closes (P5 counts as closed by PR 6, which verifies
it). The 23 keep items stay compiler-owned and are listed with reasons in
[Kept items](#kept-items). Twelve keep items also have a small part that moves; the PR that moves
it is named there. 66 + 23 = 89.

Dependencies: 1 → 2 → 3 → 4 → 5 → 6 → 7, then 8, 9 and 10 on top. 8 needs 3 (contracts on
callback parameters). 9 needs 1 (lang-item traits). 10 needs 3 (`LintRef`) and 5 (stored docs).
Keep them in one linear stack anyway; it keeps rebases simple.

Each PR section below has the same parts: what it closes, the changes, new `nv` declarations,
tests, docs, acceptance criteria and risks. The `nv` sketches use today's syntax plus only the
syntax the same PR or an earlier PR adds.

## PR 1: lang items and thin intrinsics

- **Branch:** `magic/01-lang-items`
- **Title:** Declare lang items and thin intrinsics
- **Closes:** A4, A5, A6, A13, O1, O4, P11, P13, L6, C3, T8 (11)
- **Also moves parts of:** P2, P3, L3, C8 (kept items), O4's prelude row is finished in PR 3, T7
  gets its bug fix here and is closed in PR 10.
- **Needs:** nothing. No evaluator, no new attribute machinery.

### Goal

Every place the compiler finds a library declaration by its name string finds it by a declared
role instead. Every intrinsic is "a name plus a bodyless declaration": the declaration is the
signature, and the compiler no longer holds a second copy of it.

### Changes

1. **Lang-item table.** Add `sem/lang.rs` with a closed Rust enum `LangItem` and one salsa query
   `lang_items(db) -> Arc<LangItems>` that walks the trusted packages once and maps each role to
   the declaration key carrying `#[compiler::lang("role")]`. Duplicate roles, unknown roles and
   roles in untrusted packages are errors. A missing role is an error at the first use, not a
   panic. Initial roles:

   | Role | Declaration today found by |
   | --- | --- |
   | `option`, `result`, `report` | name strings in `sem/builtins.rs` and `sem/types.rs` |
   | `iterator`, `iterable`, `iterator_next` | `nv::iter` paths in `for` checking (C3) |
   | `collection`, `from_elements`, `from_entries` | `nv::collections` paths (L5 lookup only) |
   | `equals`, `less_than`, `hash` | operation paths in patterns and keys (L6, O4) |
   | `non_suspending`, `infallible` | bound names in the effect checker (C8) |
   | `default_integer`, `default_fractional` | `scope::literal_defaults` (A13) |
   | `default_elements`, `default_entries` | `scope::literal_defaults` (A13) |
   | `bool_true`, `bool_false` | literal checking (L3) |

   `hash` is a temporary role: PR 6 removes the operation and the role with it.

2. **Annotations on `struct` and `enum`.** `grammar.js` does not accept annotations on these
   declarations today (G8). Add `repeat($.annotation)` to `struct_declaration` and
   `enum_declaration` now, so `Result` and `Option` can carry a role. PR 2 generalizes this.

3. **Replace name lookups.** Rewrite each lookup in `sem/builtins.rs` (`CoreTypes` and friends),
   `sem/types.rs`, `sem/resolve/*.rs` (for, patterns, coverage) and `sem/records.rs` to go through
   `lang_items`. Delete the string constants they used. O4's hardcoded identities table goes,
   except the prelude row (PR 3).

4. **Literal defaults by role.** Delete the `scope::literal_defaults` branch from
   `core_directive` in `grammar.js`, from `syntax/attribute.rs` and from `sem/prelude.rs`. The
   defaults now come from the four `default_*` roles (A13).

5. **Thin intrinsics.** Delete the signature tables in `valid_hook` and
   `valid_collection_hook` in `sem/core.rs`. An intrinsic is valid when its declaration is
   bodyless, carries `#[compiler::intrinsic("name")]`, lives in a trusted package, and its name is
   in a flat `INTRINSIC_NAMES: &[&str]` list (names only, for a future backend). Move the
   behaviours that the analyzer keys on hook strings today (`control.try`, `control.throw`,
   `control.is`, ...) to lang roles on the same declarations; PR 8 then removes most of them (A6,
   P13).

6. **`Primitive` tables.** Keep the `Primitive` enum (S1). Delete `Primitive::display()`; hover
   and messages read the name from the declaration that carries `compiler::primitive` (A4, A5).
   Remove the test-only `compiler::display` attribute and its test (A5). Keep `from_hook` as the
   one string map. Remove `Text` and `Path` from the enum; they become ordinary declared types in
   `nv::text` and `nv::fs` (a part of P3).

7. **Bodyless rule.** Replace the scattered "bodyless means intrinsic or host" checks with one
   function `bodyless_kind(decl) -> Option<BodylessKind>` (`Intrinsic`, `Host`, `Primitive`) in
   `sem/core.rs`, used by every caller (P13).

8. **Operation ownership.** The owner rule in `sem/operations.rs` treats core file 0 as a special
   owner. Replace it with the general rule: an operation impl is allowed in the package that
   declares the operation or the package that declares the receiver type (O1).

9. **Built-in hover.** `lsp/` re-parses the bundled sources to hover built-in types (T8). Read the
   declaration through the analysis database instead (`lang_items` plus the normal item query).

10. **Markdown renderer.** `crates/nieve_markdown/src/code.rs` lists top-level item kinds without
    `trait_declaration` and `trait_impl`. Add both and a test that renders a trait (T7 bug part).

### New `nv` declarations

```nieve unchecked
// nv/outcome.nv
#[meta::doc(#:md("Either a successful value of type `T` or an error of type `E`."))]
#[compiler::lang("result")]
pub enum Result<T, E> {
    Ok(T),
    Err(E),
}

// nv/num.nv
#[compiler::lang("default_integer")]
pub type Int = Int64;

#[compiler::lang("default_fractional")]
pub type Float = Float64;

// nv/collections.nv
#[compiler::lang("from_elements")]
pub trait FromElements { ... }

// nv/control.nv: the role replaces the hook string as the thing the analyzer keys on.
#[meta::doc(#:md("Runs a deferred action and materializes a `Result` instead of throwing."))]
#[compiler::intrinsic("control.try")]
#[compiler::lang("try")]
#[contract::calls_in_place(action, count: .ExactlyOnce)]
pub function try<T, E>(_ action: T) -> Result<T, E>;

// nv/core.nv: effect bounds become declared markers (C8 names).
#[meta::doc(#:md("Bound for callbacks that never suspend."))]
#[compiler::lang("non_suspending")]
pub trait NonSuspending {}
```

### Tests

- Unit tests in `sem/lang.rs`: duplicate role, unknown role, role in a user package, missing
  role at first use.
- `examples/semantics/invalid/`: a user package declaring `#[compiler::lang("result")]`, and an
  intrinsic whose declaration has a body.
- An analysis test that renames a bundled type in a test fixture and checks the role still
  resolves (proves lookups no longer use the name).
- Markdown renderer test for `trait` and `impl Trait for Type`.
- The corpus snapshot must not change except for the new examples.

### Docs

`docs/reference/` gains a "Lang items" page listing every role and what reads it.
`docs/attributes.md` documents `compiler::lang` and drops `compiler::display`.
The literal-defaults section moves from directive syntax to roles.

### Acceptance

- `rg '"nv::(iter|outcome|collections|op)::' crates/nieve_analysis/src` finds no lookups.
- `valid_hook` holds no type strings. `Primitive::display` is gone.
- Hover on `Int64` and `Result` works with the bundled sources read once.
- Bench numbers are no worse than base.

### Risks

- `CoreTypes` is read in hot paths. Make `lang_items` a single salsa query with a cheap `Arc`
  clone and keep the per-role accessors `#[inline]`.
- Removing `Text` and `Path` from `Primitive` touches `sem/types.rs` matching. Grep every
  `Primitive::Text` and `Primitive::Path` use.

## PR 2: one annotation grammar and declared attributes

- **Branch:** `magic/02-annotation-grammar`
- **Title:** One annotation grammar and declared attributes
- **Closes:** G1, G3, G4, G8, A1, A2, A3, T5, T6 (9)
- **Starts:** B1 (the attribute bootstrap, a kept item), G2 and G5 grammar parts (closed in PR 3).
- **Needs:** PR 1.

### Goal

The grammar has one annotation form, `#[path(args)]` and `#![path(args)]`, accepted on every
declaration and on the agreed statement-level targets. Which names exist, where they may appear
and what arguments they take comes from `attribute` declarations in `nv::lang`. Bodyless
attributes are enough here; bodies arrive with the evaluator in PR 4.

### Changes

1. **Grammar.** In `grammar.js` replace `core_directive`, `scope_import`, `scope_operations`,
   `scope_export`, `project_directive` and the closed argument shapes with one rule:
   `annotation: seq('#[', path, optional(argument_list), ']')`, and the inner form `#![...]`.
   Arguments reuse the expression grammar (`argument_list` of call expressions). Accept
   annotations on every declaration kind, enum variants, struct fields, parameters, statements,
   match arms and lambdas (G1, G3, G4, G8). Regenerate with `tree-sitter generate --abi 14`.
2. **`attribute` keyword.** Add `attribute_declaration`: annotations, optional `pub`, `attribute`,
   name, optional type parameters, parameter list, optional `-> Type`, then `;` or a block. Lower
   it in `syntax/ast/lower.rs` and add `ItemKind::Attribute` to the item model.
3. **Bootstrap (S3, B1).** The only attributes the compiler knows by path are
   `compiler::intrinsic`, `compiler::lang`, `compiler::primitive` and `meta::targets`. Everything
   else resolves like a call: the annotation path resolves to an `attribute` declaration, the
   arguments are typed against its parameters, and overload resolution picks one declaration.
4. **Constant arguments.** Add `sem/constant.rs`: an argument is valid when it is a literal, a
   `#:md(...)` literal, an enum case (`.Case` or `.Case(constant)`), a list or map of constants,
   or a reference to a `pub const`. Anything else gets `annotation.non_constant_argument`. The
   checked value is stored as `ConstValue` (PR 5 persists it).
5. **Targets.** Each `attribute` carries `#[meta::targets([...])]`. Replace the three hardcoded
   where-allowed lists (`syntax/attribute.rs`, `sem/core.rs`, the LSP completion filter) with a
   lookup of the declaration's targets (A2).
6. **Delete the closed name list** in `syntax/attribute.rs` and the per-name lowering. Unknown
   annotation paths are ordinary unresolved-name diagnostics with the normal "did you mean" (A1).
   The hand-written recovery diagnostics for broken directives in `syntax/recovery.rs` go; the
   general call-argument diagnostics replace them (T5).
7. **Doc attribute and `Markdown`.** Declare `Markdown` as a struct in `nv::text` wrapping a
   `String`, and `meta::doc` as an attribute taking it. `#:md` stays a grammar literal until PR 4
   (A3).
8. **Highlighting.** Drop the per-attribute words from `editors/nvim/queries/nieve/highlights.scm`
   and `site/src/lib/nieve-highlight.ts`. Highlight the annotation path as `@attribute` and
   argument labels like call labels (T6).
9. **Scope and project directives** now parse through the general form. Lower them into the same
   AST data the resolver reads today, so their semantics do not change in this PR. PR 3 types
   their arguments.
10. **Namespaces.** Create `nv/src/lang/{meta,compiler,contract,scope,project,collection}.nv` as
    modules `nv::lang::meta` and so on, register them in `crates/nieve_core_lib/src/lib.rs`, and
    have the prelude make the short names (`meta::doc`) visible. See the open decision on module
    layout.

### New `nv` declarations

```nieve
// nv/lang/meta.nv
#[meta::doc(#:md("Where an attribute may be written."))]
pub enum AttributeTarget {
    Package,
    Module,
    Function,
    Method,
    Parameter,
    Struct,
    Field,
    Enum,
    Variant,
    Trait,
    Operation,
    Implementation,
    TypeAlias,
    Constant,
    Attribute,
    Statement,
    MatchArm,
    Lambda,
}

#[meta::targets([.Attribute])]
pub attribute targets(_ targets: Vec<AttributeTarget>);

#[meta::targets([.Function, .Method, .Struct, .Field, .Enum, .Variant, .Trait, .Operation,
    .TypeAlias, .Constant, .Attribute, .Module])]
pub attribute doc(_ text: Markdown);

// nv/lang/compiler.nv: bootstrap attributes are still declared, for hover and completion.
#[meta::targets([.Function, .Method, .Attribute])]
pub attribute intrinsic(_ name: String);

#[meta::targets([.Struct, .Enum, .Trait, .TypeAlias, .Function, .Method, .Operation])]
pub attribute lang(_ role: String);
```

### Tests

- `examples/syntax/valid/`: annotations on every target kind, inner and outer.
- `examples/syntax/invalid/`: unclosed annotation, missing path.
- `examples/semantics/invalid/`: unknown attribute, wrong target, wrong argument type, a
  non-constant argument, ambiguous overload.
- A test with a user-declared attribute (bodyless) used on a function, proving names come from
  declarations.
- Tree-sitter corpus tests in `crates/tree-sitter-nieve/test/corpus/` updated.
- Corpus snapshot blessed; every changed line is an expected diagnostic or highlight change.

### Docs

`docs/attributes.md` becomes the reference for the general form, the `attribute` keyword, the
bootstrap set, constant arguments and targets. Grammar pages in `docs/reference/` drop the
per-directive rules.

### Acceptance

- `grammar.js` contains no attribute names except inside comments.
- `rg 'meta::doc|scope::import|contract::' crates/nieve_syntax/src` finds only tests.
- Completion and hover on an annotation path show the `attribute` declaration.
- Bench numbers are no worse than base.

### Risks

- Grammar conflicts between annotations on statements and expression statements. Add explicit
  `prec` and keep `conflicts` minimal; run the tree-sitter tests.
- Parameter-level annotations change the shape of parameter nodes; update
  `syntax/ast/lower.rs` and every query that reads parameter children.

## PR 3: typed entity references

- **Branch:** `magic/03-entity-refs`
- **Title:** Typed entity references and declared scope attributes
- **Closes:** G2, G5, A7, A8, A9, A10, A11, A12, A14, A15, O3, P9, T1, T2, T9, B4 (16)
- **Finishes:** the prelude row of O4 (PR 1), the attribute surface of O5 (kept).
- **Needs:** PR 2.

### Goal

Attribute parameters can name program entities with typed references. Resolution and completion
of an argument are driven by the parameter's type. `scope::import`, `scope::operations`,
`scope::export`, the contracts, `collection::default_storage` and the project directives become
declared attributes on top of them.

### Changes

1. **Reference types.** Declare the reference types in `nv/lang/refs.nv` as lang items with
   opaque representation. The compiler owns one resolution rule per lang role (S3): when an
   argument's parameter type is a reference type, the argument expression is resolved as a name
   in the namespace the role names, not as a value.
2. **Member lists.** A `#[refs::within(param)]` annotation on a parameter says "resolve these
   names inside the module given by `param`". This is how `types: [...]` lists get typed without
   dependent types (see the open decision).
3. **Scope attributes.** Rewrite `sem/imports.rs`, `sem/prelude.rs` and `sem/module.rs` to read
   stored `ConstValue`s of the declared attributes instead of the directive AST nodes. Delete the
   lowering of the old directive nodes from PR 2 step 9 (G2, A10, A11, A12, O3).
4. **Prelude role.** The prelude module carries `#![compiler::lang("prelude")]`. The resolver
   finds it by role, not by `nv::prelude` (O4's last row).
5. **Contracts.** `contract::calls_in_place` and `contract::implies` take `ParamRef` and declared
   enums. Decoding moves out of `sem/contracts.rs` into constant evaluation of the arguments; the
   proof logic in `sem/contracts/proof.rs` stays (A7, A8). `not` becomes an ordinary declared
   function whose narrowing comes from a contract, not from its hook string (P9).
6. **Default storage.** `collection::default_storage(_ storage: TypeRef)` (A9).
7. **Project manifests.** Declare `project::package` and `project::dependency`. Package discovery
   in `analysis/package.rs` and `analysis/db/graph.rs` keeps a syntactic reader of the general
   annotation form that runs before analysis (file names and layout stay, S6). Delete the text
   fallback that scans for `project::package` by substring (A14, G5).
8. **Trust as a permission.** The bundled `nv/package.nv` declares
   `#![project::package(nv, permissions: [.LangItems, .Intrinsics])]`. The permission only takes
   effect for packages the session marks trusted (bundled and host). Checks read the permission,
   not the package name (A15).
9. **Completion.** In an annotation argument position, completion asks the parameter type: a
   reference type lists names in its namespace (`within` honored), an enum lists cases, a label
   position lists unused labels. Reuse the call completion code in `analysis/syntax/` (the
   `call` and `argument_label` modules); delete `analysis/syntax/import_completion.rs` and the
   inner-directive completion code (T1, T2).
10. **Code actions.** The import and throws fixes (`sem/import_fix.rs`, `sem/throws_fix.rs`) build
    their edit text from the attribute declaration's parameter labels instead of string templates
    (T9).

### New `nv` declarations

```nieve
// nv/lang/refs.nv
#[compiler::lang("module_ref")]
pub type ModuleRef;

#[compiler::lang("type_ref")]
pub type TypeRef;

#[compiler::lang("callable_ref")]
pub type CallableRef;

#[compiler::lang("param_ref")]
pub type ParamRef;

#[compiler::lang("lint_ref")]
pub type LintRef;

#[meta::targets([.Parameter])]
pub attribute within(_ scope: ParamRef);

// nv/lang/scope.nv: one attribute, three overloads told apart by labels.
#[meta::targets([.Module])]
pub attribute import(_ module: ModuleRef, #[refs::within(module)] types: Vec<TypeRef>);

#[meta::targets([.Module])]
pub attribute import(_ module: ModuleRef, #[refs::within(module)] members: Vec<CallableRef>);

#[meta::targets([.Module])]
pub attribute import(_ module: ModuleRef, as alias: String);

// nv/lang/contract.nv
pub enum CallCount {
    ExactlyOnce,
    AtMostOnce,
    AtLeastOnce,
    Unknown,
}

#[meta::targets([.Function, .Method])]
pub attribute calls_in_place(_ slot: ParamRef, count: CallCount);

pub enum Outcome {
    Returned(Bool),
    ReturnedNormally,
}

#[compiler::lang("type_test")]
pub type TypeTest;

// An overload of `is` that is only valid in constant position and builds a TypeTest.
#[compiler::intrinsic("contract.is")]
pub function is<T>(_ value: ParamRef) -> TypeTest;

#[meta::targets([.Function, .Method])]
pub attribute implies(when: Outcome, condition: TypeTest);

// nv/control.nv: `not` is an ordinary function with a contract.
#[compiler::intrinsic("control.not")]
#[contract::implies(when: .Returned(true), condition: negated(value))]
pub function not(_ value: Bool) -> Bool;
```

The exact contract argument spelling (`.Returned(true)` versus today's `returned(true)`, and the
`negated` form) is an open decision; the default is shown.

### Tests

- `examples/semantics/valid/`: imports by `types:`, `members:` and `as:`; exports; operations;
  a user attribute taking a `TypeRef`.
- `examples/semantics/invalid/`: a `types:` entry that is a function, a member that is not in the
  module, an unknown module, an untrusted package declaring a lang item.
- LSP tests: completion inside `types: [|]` lists only types of that module; inside `members:`
  only callables; inside `count: .|` the `CallCount` cases.
- Package tests in `analysis/package.rs` for manifests written in the general form.
- Contract proof tests unchanged in outcome.

### Docs

`docs/modules.md` (or the current module doc) describes imports through the declared attribute.
`docs/attributes.md` documents reference types and `within`. `docs/contracts.md` (or the current
contracts doc) shows the declared contract attributes. Update the examples in `docs/` first.

### Acceptance

- `analysis/syntax/import_completion.rs` is gone.
- No code in `sem/` matches on the attribute path strings `scope::import`, `scope::export`,
  `scope::operations` or `contract::*` outside the bootstrap.
- Import resolution and the package graph are no slower in `bench:incremental`.

### Risks

- Imports feed name resolution, and attribute arguments now need name resolution. Break the
  cycle: resolve reference-typed arguments in a separate query that only sees module-level
  declarations, never bodies.
- The manifest reader must not depend on semantic analysis. Keep it syntactic and test it on
  broken manifests.

## PR 4: compile-time evaluator and literal callables

- **Branch:** `magic/04-const-eval`
- **Title:** Compile-time evaluator and literal callables
- **Closes:** G6, G7, G11, L1, L2, B8, B12 (7)
- **Builds:** B2 and B3 (kept items: the evaluator and the source-aware literal types are compiler
  work, not recognition by name). Moves the range table part of P1.
- **Needs:** PR 3.

### Goal

The compiler can run a restricted subset of Nieve at compile time. Attribute bodies and the new
`literal` callables run on it. Literal checking stops being a Rust table: `#:Int8(300)` fails
because the `Int8` literal callable throws, not because `sem/literals.rs` has a range row.

### Changes

1. **Evaluator.** Add `analysis/eval/` (a new module, not a new crate, unless the crate layering
   in `AGENTS.md` says otherwise). It interprets the typed body IR the analyzer already builds.
   Supported: constants, arithmetic and comparison on primitives, `if`, `match`, `for` over
   constant collections, struct and enum construction, calls to functions marked eligible, and
   `throw`. Not supported: host functions, suspension, effects other than `throws`. Every run has
   a fuel limit and a recursion limit; running out is a diagnostic, never a hang.
2. **Intrinsics get a consumer.** Implement the evaluator side of the arithmetic, comparison and
   string intrinsics listed in `INTRINSIC_NAMES`. This is the first code that executes hooks.
3. **Salsa.** One query `eval_const(db, ConstKey) -> Result<ConstValue, EvalError>`. Values are
   interned and cheap to compare, so downstream queries backdate.
4. **Callable kinds.** Add the `literal` keyword (and `loader`, `searcher` from B12) as callable
   kinds in `grammar.js` and the item model. A `literal` callable takes one source-aware literal
   parameter (B3) and returns the literal's type or throws.
5. **General typed literals.** Replace the `#:md("...")` rule and the numbers-only
   `#:Type(number)` rule with one `typed_literal: '#:' path optional(type_arguments) argument_list`
   (G6, G7). It resolves the path to a `literal` callable and evaluates it.
6. **Numeric literals.** Bare numeric literals still default by role (PR 1). An explicitly typed
   literal goes through the type's `literal` callable. Delete the range table in
   `sem/literals.rs` (L1, P1 part).
7. **Strings.** Escape decoding stays in Rust inside the source-aware `TextLiteral`, exposed as an
   intrinsic. The link from a string literal to `String` is the declared default `literal` (L2,
   G11).
8. **String family.** Declare `Markdown` (from PR 2) and `StringBuilder` as real types. Add
   type-prefixed string literals: `type_name string`, parsed like `Set [..]`, calling the type's
   `literal` callable (B8).
9. **Loaders and searchers.** Declare the kinds and type-check them. `scope::import` accepts a
   loader call that returns a `CodeObject`. Resources a loader reads are supplied by the session as
   salsa inputs; analysis never reads disk (B12, see the open decision).
10. **Attribute bodies.** An `attribute` with a body is evaluated with its constant arguments; its
    return value becomes the stored value in PR 5.

### New `nv` declarations

```nieve unchecked
// nv/lang/literals.nv
#[compiler::lang("integer_literal")]
pub type IntegerLiteral;

#[compiler::lang("text_literal")]
pub type TextLiteral;

pub enum LiteralError {
    OutOfRange(min: String, max: String),
    Malformed(String),
}

// nv/num.nv
#[meta::doc(#:md("Checks that an integer literal fits in eight signed bits."))]
pub literal Int8(_ source: IntegerLiteral) -> Int8 throws LiteralError {
    if source.less_than_int(-128) or source.greater_than_int(127) {
        throw(LiteralError.OutOfRange(min: "-128", max: "127"))
    }
    source.truncate_int8()
}

// nv/text.nv
pub struct Markdown {
    source: String,
}

pub literal md(_ source: TextLiteral) -> Markdown throws LiteralError {
    Markdown(source: source.decoded())
}

pub struct StringBuilder {
    parts: Vec<String>,
}
```

Use the real comparison operators and method names that exist at the time; the bodies above show
the shape, not final API names.

### Tests

- Evaluator unit tests: arithmetic, `match`, a loop, a throw, fuel exhaustion, recursion limit.
- `examples/semantics/invalid/`: `#:Int8(300)`, `#:UInt8(-1)`, a malformed `#:md`, a user
  `literal` that throws, a loader used without a session resource.
- `examples/semantics/valid/`: a user `literal` callable and a type-prefixed string literal.
- An incremental test: editing an unrelated function does not re-run `eval_const` for a literal.

### Docs

New `docs/compile-time.md` (or extend the existing evaluator note) for the evaluator, its limits
and callable kinds. `docs/literals.md` (or the current literal doc) replaces the range table with
`literal` callables. Document type-prefixed literals next to `Set [..]`.

### Acceptance

- `sem/literals.rs` contains no numeric ranges.
- `grammar.js` contains no `md` rule.
- `bench:incremental` shows no regression for edits that do not touch literals.

### Risks

- This is the largest PR. Keep the evaluator independent of LSP code and keep its supported subset
  explicit: an unsupported construct is a diagnostic, not a panic.
- Error spans: a literal callable's throw must be reported at the literal, with the callable's
  message.

## PR 5: stored attribute values and reflection

- **Branch:** `magic/05-attribute-values`
- **Title:** Stored attribute values and reflection
- **Closes:** T3, T4, B6 (3)
- **Also:** the `reflect` namespace part of B10 is declared here; B10 closes in PR 10.
- **Needs:** PR 4.

### Goal

Every attribute use produces a value that is a normal `nv` struct or enum, kept in a side table.
Tooling and the compiler read attribute meaning from that table. Compile-time code can reflect on
declarations through a small set of intrinsics.

### Changes

1. **Side table.** Query `attributes_of(db, DefKey) -> Arc<[AttributeValue]>` where
   `AttributeValue { attribute: FunctionKey, span, value: ConstValue }`. For a bodyless attribute
   the value is a record of its bound arguments; for one with a body it is the returned value.
2. **Retention.** `meta::retention(_ level: Retention)` on an attribute declaration, with
   `.Compile` as the default. `.Runtime` values are marked for a future backend; nothing else
   changes today.
3. **Reflection intrinsics.** `reflect::attributes<A>`, `reflect::items_with<A>`,
   `reflect::fields<T>` and `reflect::variants<T>`. They run only in the evaluator and return
   declared structs. Their results are tracked by salsa so an edit to a struct re-runs only the
   code that reflected on it.
4. **Hover from values.** Hover reads `meta::doc` from `attributes_of`, not from the AST. Keyword
   hover topics stay a table (T3 keeps that part).
5. **Contract rendering.** Signature help and hover print contracts by formatting their stored
   values with one generic value printer, replacing the per-contract text code in `sem/contracts.rs`
   (T4).

### New `nv` declarations

```nieve
// nv/lang/meta.nv
pub enum Retention {
    Compile,
    Runtime,
}

#[meta::targets([.Attribute])]
pub attribute retention(_ level: Retention);

// nv/lang/reflect.nv
pub struct Field {
    name: String,
    type_name: String,
    index: UInt,
}

pub struct Variant {
    name: String,
    fields: Vec<Field>,
}

#[compiler::intrinsic("reflect.fields")]
pub function fields<T>() -> Vec<Field>;

#[compiler::intrinsic("reflect.variants")]
pub function variants<T>() -> Vec<Variant>;

#[compiler::intrinsic("reflect.attributes")]
pub function attributes<A>(of item: TypeRef) -> Vec<A>;

#[compiler::intrinsic("reflect.items_with")]
pub function items_with<A>() -> Vec<TypeRef>;
```

### Tests

- Analysis tests that read `attributes_of` for every bootstrap and declared attribute in the
  corpus and check the values.
- Evaluator tests for each reflection intrinsic, including a generic struct.
- Incremental test: editing a field type re-runs `reflect::fields` for that type only.
- LSP snapshot tests for hover and signature help unchanged in content.

### Docs

`docs/attributes.md` gains "Values and retention" and "Reflection" sections.

### Acceptance

- No hover or contract text code walks attribute AST nodes.
- The corpus snapshot's hover and signature output is unchanged.

### Risks

- Values must be deterministic and interned, or salsa will not backdate and every edit will
  ripple. Test it.

## PR 6: generic storages, key-bound traits, Equatable and Hashable

- **Branch:** `magic/06-generic-storages`
- **Title:** Generic storages, key-bound traits, Equatable and Hashable
- **Closes:** P4, P5 (verify), P12, L4, O2, B9 (6)
- **Moves:** the type special cases part of C2 (kept).
- **Needs:** PR 5 (reflection is used by the coverage checker for declared enums), PR 1.

### Goal

Only `Vec` stays a primitive storage, because `FromElements` takes it. The other eight storages
are declared generic types in `nv::collections`. Key requirements are trait bounds, not a Rust
table per storage. `Equatable` and `Hashable` are traits.

### Changes

1. **Opaque declared types.** A bodyless generic `type` in a trusted package with no
   `compiler::primitive` is an opaque nominal type. Add `Type::Opaque` (or reuse the nominal type
   path) so `HashMap<K, V>` no longer goes through `Type::Applied(Primitive, ...)` (P4).
2. **Remove eight `Primitive` variants** and `collection_arity`. Arity comes from the
   declaration's type parameters.
3. **Key bounds.** Delete the per-storage key table in `sem/types.rs` and the collection checks
   (P12). `HashMap`, `HashSet`, `IndexMap` and `IndexSet` declare `K: Hashable`; `TreeMap` and
   `TreeSet` declare `K: Ordered`.
4. **Traits.** Add `Equatable`, `Hashable` (refining `Equatable`) and `Ordered`. Remove the `hash`
   operation and the temporary `hash` lang role from PR 1. `equals` stays an operation; it is
   linked to `Equatable` with a declared attribute so `equals(a, b)` dispatches to the conformance
   (B9, O2).
5. **Bracket literal inference.** The algorithm in `sem/types.rs` stays. It reads the target's
   `FromElements` or `FromEntries` conformance and the default roles instead of the storage enum
   (L4).
6. **Match special cases.** Coverage over `Bool` and `Option` uses their declarations (and the
   `bool_true`/`bool_false` roles), not hardcoded type checks (C2 part).
7. **`Entry`.** Add a regression test that `Entry` is a library struct and pattern matching on it
   works (P5, done upstream in #138).

### New `nv` declarations

```nieve unchecked
// nv/op.nv
#[meta::doc(#:md("Values that can be compared for equality."))]
#[compiler::lang("equatable")]
pub trait Equatable {
    function equals(self, _ rhs: Self) -> Bool;
}

#[meta::doc(#:md("Values with a hash compatible with `equals`."))]
#[compiler::lang("hashable")]
pub trait Hashable: Equatable {
    function hash(self) -> UInt;
}

#[meta::doc(#:md("Values with a total order."))]
pub trait Ordered: Equatable {
    function less_than(self, _ rhs: Self) -> Bool;
}

#[meta::doc(#:md("Tests whether two values are equal."))]
#[op::provided_by(Equatable)]
pub operation equals;

// nv/collections.nv
#[meta::doc(#:md("A hash map that iterates in unspecified order."))]
pub type HashMap<K: Hashable, V>;

impl<K: Hashable, V> FromEntries for HashMap<K, V> {
    type Key = K;
    type Value = V;

    #[compiler::intrinsic("collection.from_entries")]
    function from_entries(_ entries: Vec<Entry<K, V>>) -> Self;
}
```

Write bounds in the form the grammar supports at the time (`<K: Hashable>` or a `where` clause).

### Tests

- `examples/semantics/invalid/`: a `HashMap` keyed by a struct without `Hashable`, a `TreeSet` of
  a type without `Ordered`, an `Equatable` impl with the wrong signature.
- `examples/semantics/valid/`: a user struct implementing `Hashable` used as a key; bracket
  literals inferring every storage.
- Regression test for `Entry` (P5).

### Docs

`docs/collections.md` (or current) explains storages as declared types and key bounds as traits.
`docs/operations.md` explains `equals` and `Equatable`. Remove every mention of a `hash`
operation.

### Acceptance

- `Primitive` has no storage variants except `Vec`.
- `rg 'collection_arity|key_bound' crates/` finds nothing.

### Risks

- Collection types are everywhere in the analyzer. Do the `Type` change first, in its own commit,
  with all tests passing, then move the declarations.
- Trait solving on every map literal can cost time. Cache conformance lookups per type.

## PR 7: derive templates and bodyless impls

- **Branch:** `magic/07-derive`
- **Title:** Derive templates and bodyless impls
- **Closes:** B5, O7 (2)
- **Needs:** PR 6 (traits to derive), PR 5 (reflection), PR 4 (evaluator).

### Goal

`impl Equatable for Point {}` with no members synthesizes the members from a library template.
The rule "a bodyless impl means synthesize" is compiler-owned; every derive is library code.

### Changes

1. **`derive::template`.** An impl annotated `#[derive::template]` over a type parameter is a
   template. A bodyless impl of the same trait for a concrete type instantiates it.
2. **Compile-time loops.** In a template body, `for field in reflect::fields<Self>()` is unrolled
   at compile time, and each iteration is type-checked with `field` bound to a constant. Field
   access by reflected field is `reflect::get(self, field)`, typed by the field's type.
3. **Synthesized members** get spans pointing at the bodyless impl, so errors and go-to-definition
   land there.
4. **Memberwise builder.** The synthesized struct initializer in `sem/records.rs` becomes a
   built-in derive template declared in `nv::lang`, applied to structs that declare no
   initializer. Hover and rename keep anchoring to fields (O7).
5. **Derives shipped:** `Equatable`, `Hashable`, and the memberwise initializer.

### New `nv` declarations

```nieve
// nv/op.nv
#[derive::template]
impl<T> Equatable for T {
    function equals(self, _ rhs: Self) -> Bool {
        for field in reflect::fields<Self>() {
            if not(equals(reflect::get(self, field), reflect::get(rhs, field))) {
                return false
            }
        }
        true
    }
}

// user code
pub struct Point {
    x: Int,
    y: Int,
}

impl Equatable for Point {}
impl Hashable for Point {}
```

### Tests

- `examples/semantics/valid/`: derived `Equatable` and `Hashable` on structs and enums; a derived
  key used in a `HashMap`.
- `examples/semantics/invalid/`: deriving `Equatable` for a struct with a field that is not
  `Equatable`, with the error pointing at the field and the impl.
- Memberwise initializer tests unchanged in outcome.

### Docs

`docs/traits.md` (or current) gains "Derived conformances". The recorded decision against token
macros is stated there.

### Acceptance

- `sem/records.rs` holds no initializer synthesis code; it calls the template machinery.

### Risks

- Unrolled loops multiply checking work. Cache instantiation per (template, type) pair.

## PR 8: effect-polymorphic callbacks

- **Branch:** `magic/08-effect-callbacks`
- **Title:** Effect-polymorphic callbacks
- **Closes:** P6, P7, P8, P10, B11 (5)
- **Needs:** PR 3 (contracts on callback parameters), PR 1.

### Goal

Functions can be generic over the effects of a callback. `try`, `try_report`, `map`, `map_err`
and `or_throw` become ordinary declarations with effect parameters, as `docs/effects.md` already
sketches. The analyzer stops keying behaviour on hook strings, which closes P6.

### Changes

1. **Effect parameters.** `type_parameters` in `grammar.js` accept `effect E`. Function types
   accept `effects E`. The effect checker in `sem/` substitutes effect arguments like type
   arguments, and infers them at call sites.
2. **Effect operators.** `errors_of(E)` (the error types in `E`) and `without_errors(E)` (`E` minus
   its `throws` part), declared as lang items and computed by the effect algebra (C8 stays).
3. **Rewrite the control functions.** `try`, `try_report`, `Option.map`, `Result.map`,
   `Result.map_err` and `or_throw` get effect-polymorphic signatures. Delete the hook-keyed special
   cases for them in the effect checker (P8, P10).
4. **`throw` and `Report`.** Replace the `Report` special case with an overload of `throw` that
   takes `Report<E>` and throws `E`. Overload resolution prefers the more specific parameter type
   (P7).
5. **Remove behaviour lang roles** `try`, `try_report`, `throw` and `is` from PR 1 that are no
   longer read. `is<T>` stays an intrinsic (a runtime type test, P9 kept part). After this step no
   analyzer code branches on an intrinsic name (P6).
6. **Docs-recognized callables.** `widen` becomes a thin intrinsic with a declared signature.
   `convert`, `narrow`, `provide`, `Exit` and `Cause` are declared as lang items where the docs
   name them; the docs say that recognition is by role. Their semantics beyond the signature are
   not designed yet; see the open decision (B11).

### New `nv` declarations

```nieve
// nv/control.nv
#[meta::doc(#:md("Runs `action` and materializes its errors as a `Result`."))]
#[contract::calls_in_place(action, count: .ExactlyOnce)]
pub function try<T, effect E>(
    _ action: function() -> T effects E
) -> Result<T, errors_of(E)> effects without_errors(E);

#[compiler::intrinsic("control.throw")]
pub function throw<E>(_ error: E) -> Never throws E;

#[compiler::intrinsic("control.throw_report")]
pub function throw<E>(_ report: Report<E>) -> Never throws E;

// nv/outcome.nv
impl<T, E> Result<T, E> {
    #[contract::calls_in_place(transform, count: .AtMostOnce)]
    pub function map<U, effect F>(
        self,
        _ transform: function(_ value: T) -> U effects F
    ) -> Result<U, E> effects F;
}
```

### Tests

- `examples/semantics/valid/`: `try` with a throwing trailing lambda, `map` with a throwing
  callback, nested `try`.
- `examples/semantics/invalid/`: an unhandled error escaping a callback, `throw` of a `Report`
  whose error is not handled.
- Effect checker unit tests for `errors_of` and `without_errors`.
- `rg '"control\.' crates/nieve_analysis/src/semantic` finds only the name list.

### Docs

`docs/effects.md` moves the effect-polymorphism sketch from "planned" to the reference.
`docs/reference/` documents effect parameters.

### Acceptance

- The effect checker has no code path keyed on a function name or hook string.
- `bench:incremental` shows no regression.

### Risks

- Effect inference with polymorphic callbacks can loop. Bound the fixpoint and test a recursive
  case.

## PR 9: one impl form

- **Branch:** `magic/09-one-impl-form`
- **Title:** One impl form
- **Closes:** G9, L5 (2)
- **Needs:** PR 1 (`from_elements`/`from_entries` roles), PR 6.

### Goal

There is one `impl X for T` form. Whether `X` is a trait or an operation comes from resolving `X`,
not from its capitalization, and collection construction impls are ordinary trait impls.

### Changes

1. **Grammar.** Merge `trait_impl`, `operation_impl` and `collection_impl` into one
   `impl_declaration` with an optional `for` clause. Delete the capitalization-based precedence
   and its conflicts (G9). Regenerate the parser.
2. **Lowering.** `syntax/ast/lower.rs` emits one impl node. The resolver decides the kind after
   resolving the path: a trait gives a trait impl, an operation gives an operation impl, anything
   else is an error.
3. **Construction.** `FromElements` and `FromEntries` impls go through the general trait impl
   path; delete the collection impl special handling in `sem/` (L5).
4. **Tooling.** Update highlight queries, the markdown renderer item list and the site
   highlighter for the merged node (PR 10 then generates these lists).

### New `nv` declarations

None. Existing impls keep their source text; only the parse tree changes. A lowercase trait name
or an uppercase operation name now works.

### Tests

- `examples/syntax/valid/`: `impl Equatable for Point`, `impl nv::op::add for Money`,
  `impl FromElements for Readings`.
- `examples/semantics/invalid/`: `impl some_function for Point`.
- Tree-sitter corpus tests for the merged node.

### Docs

The grammar reference and `docs/operations.md` describe one impl form.

### Acceptance

- `grammar.js` has one impl rule. No code inspects the case of an identifier to pick a kind.

### Risks

- Downstream queries and editor tooling match the old node names. `rg` for each old name across
  `crates/`, `editors/` and `site/` before deleting.

## PR 10: generated tooling tables and typed diagnostic codes

- **Branch:** `magic/10-tooling-tables`
- **Title:** Generated tooling tables and typed diagnostic codes
- **Closes:** T7, T10, C10, O8, B10 (5)
- **Needs:** PR 3 (`LintRef`), PR 5 (stored docs), PR 9 (final node names).

### Goal

Lists that exist in several places are generated from one source. Diagnostic codes are declared
in `nv::lang`, so `lint::allow` can name them with a `LintRef`, and Rust uses typed constants.

### Changes

1. **Top-level item list.** A `build.rs` in `crates/nieve_syntax` reads
   `crates/tree-sitter-nieve/src/node-types.json` and generates the item-kind list. The markdown
   renderer and `syntax/highlight.rs` use it. The site build reads a generated JSON file instead of
   its own list in `site/src/lib/nieve-highlight.ts` (T7).
2. **Declared diagnostics.** Each code becomes a `pub diagnostic` declaration in
   `nv/src/lang/diagnostics/*.nv`, grouped by domain (`syntax`, `semantic`, `annotation`, ...),
   with `meta::doc` and a default level. A `build.rs` in `crates/nieve_analysis` generates a Rust
   `enum Code` from them. Replace every diagnostic code string with a `Code` variant (T10).
3. **Lints.** `lint::allow`, `lint::warn` and `lint::deny` take a `LintRef`. Only diagnostics
   declared as lints can be lowered or raised; errors cannot be silenced (see
   `docs/attributes.md`).
4. **Lint-like rules.** Naming style (`sem/constant_name.rs` and the other naming checks) and the
   declaration rules listed in C10 become lints with declared codes. The reserved `nv` root stays
   an error (O8, C10).
5. **Remaining namespaces.** Declare `diagnostic`, `tooling` (`tooling::embedded`) and
   `capability` attributes in `nv::lang` with targets and stored values. Consumers beyond storage
   and hover are not part of this stack (B10, see the open decision).

### New `nv` declarations

```nieve
// nv/lang/diagnostics/semantic.nv
pub enum Level {
    Allow,
    Warn,
    Deny,
    Error,
}

#[meta::doc(#:md("Constant names use `UPPER_SNAKE_CASE`."))]
#[diagnostic::level(.Warn)]
pub diagnostic constant_name;

#[meta::doc(#:md("A name could not be resolved."))]
#[diagnostic::level(.Error)]
pub diagnostic unresolved_name;

// nv/lang/lint.nv
#[meta::targets([.Function, .Method, .Struct, .Enum, .Module, .Statement, .Constant])]
pub attribute allow(_ lint: LintRef, reason: Markdown);

// user code
#[lint::allow(nv::semantic::constant_name, reason: #:md("Mirrors a C header."))]
pub const max_retries: Int = 3;
```

### Tests

- A test that every `Code` variant emitted by the analyzer has a declaration, and every
  declaration is emitted by at least one test.
- `examples/semantics/valid/`: an allowed lint. `examples/semantics/invalid/`: `lint::allow` on an
  error code, an unknown `LintRef`.
- A test that the generated item list matches `node-types.json`.

### Docs

`docs/reference/diagnostics.md` is generated (or checked) from the declarations.
`docs/attributes.md` documents the lint attributes.

### Acceptance

- `rg '"(syntax|semantic|annotation)\.[a-z_]+"' crates/nieve_analysis/src` finds no code strings.
- The site, the markdown renderer and the highlighter share one generated item list.

### Risks

- 134 codes is a large mechanical change. Do it with a script, one domain per commit, and keep the
  corpus snapshot unchanged except for code spelling if the spelling changes.

## Open decisions

None of these block the work. Take the default, record it in the PR description under "Decisions
taken", and keep going.

| # | Decision | Default | PR |
| --- | --- | --- | --- |
| D1 | Lang-item spelling | `#[compiler::lang("role")]` with a closed Rust role enum | 1 |
| D2 | `Bool` as an enum | Keep `Bool` primitive; `true`/`false` are lang roles | 1 |
| D3 | `NonSuspending`/`Infallible` form | Marker traits with lang roles in `nv::core` | 1 |
| D4 | Namespace layout | `nv/src/lang/<ns>.nv` as `nv::lang::<ns>`, re-exported | 2 |
| D5 | Attribute target names | The `AttributeTarget` enum in PR 2 | 2 |
| D6 | Attribute return values | Bodyless: argument record. Body: returned value | 2, 5 |
| D7 | Entity-ref resolution | One compiler rule per reference lang role (S3) | 3 |
| D8 | Member list depends on an argument | `#[refs::within(param)]` on the parameter | 3 |
| D9 | Contract argument spelling | `.Returned(true)`, `is<T>(param)`, `negated(param)` | 3 |
| D10 | Trust rule | `permissions:` in `project::package`, honored for trusted origins | 3 |
| D11 | Loader resources | Session supplies them as salsa inputs | 4 |
| D12 | Opaque declared storages | `Type::Opaque` for bodyless trusted generic types | 6 |
| D13 | Ordered key bound | `Ordered: Equatable` with `less_than` | 6 |
| D14 | `equals` to `Equatable` link | `#[op::provided_by(Equatable)]` on the operation | 6 |
| D15 | Derive loop syntax | Plain `for` over `reflect::fields<Self>()`, unrolled | 7 |
| D16 | Effect operators | `errors_of(E)` and `without_errors(E)` as lang items | 8 |
| D17 | `convert`, `narrow`, `provide` | Declared by role; semantics designed separately | 8 |
| D18 | Diagnostic declaration form | New `diagnostic` item kind | 10 |
| D19 | `capability` and `tooling` | Declared and stored; no enforcement yet | 10 |
| D20 | Retention default | `.Compile` (recorded); `.Runtime` only marks values | 5 |
| D21 | The `#=` prefix | Not added in this stack; B13 is kept syntax | 4 |

## Kept items

These 23 items stay compiler-owned. The reason is from `00`. Where a part still moves, the PR that
moves it is named.

| Item | Reason it stays | Part moved |
| --- | --- | --- |
| G10 | The sign in a number token is lexical | none |
| G12 | Reserved words and `default` are syntax | none |
| G13 | Operators and holes are syntax with fixed lowering | none |
| G14 | Bracket literals are syntax | semantics in L4 (PR 6), L5 (PR 9) |
| P1 | The twelve numeric scalars are true primitives (S1) | range table, PR 4 |
| P2 | `Never`, `Unit` and `Any` are type-system primitives | `Bool` roles, PR 1 |
| P3 | `String` is a primitive | `Text` and `Path` leave the enum, PR 1 |
| L3 | `()` is syntax | boolean literal roles, PR 1 |
| O5 | Module and package identity is the resolver's job | attribute surface, PR 3 |
| O6 | Receivers and `self` are language semantics | none |
| C1 | `if`, `while` and binding conditions are control flow | none |
| C2 | The `match` algorithm is the compiler's | type special cases, PR 6 |
| C4 | `defer` is control flow | none |
| C5 | Jumps, lambdas and in-place calls are control flow | none |
| C6 | Pipelines, composition and holes are syntax | none |
| C7 | Mutation and places are language semantics | none |
| C8 | The effect algebra is the compiler's | the two bound names, PR 1 |
| C9 | `Self`, initializers and variant shorthand are syntax | none |
| B1 | The attribute bootstrap must exist, kept minimal (S3) | built in PR 2 |
| B2 | The evaluator is compiler work, not name recognition | built in PR 4 |
| B3 | Source-aware literal types are lang items with opaque form | built in PR 4 |
| B7 | Interpolation lowering is syntax; operation and builder declared | builder type, PR 4 |
| B13 | The `#=` and `#!` prefixes are syntax | none (D21) |

## Coverage table

Every item in `00`, its verdict there, and where it ends. "kept" items are explained in
[Kept items](#kept-items).

| Item | Title in `00` | Verdict | PR |
| --- | --- | --- | --- |
| G1 | The attribute argument shape is closed | move | 2 |
| G2 | `scope::import` is a grammar rule | move | 3 |
| G3 | `scope::operations` is a grammar rule | move | 2 |
| G4 | `scope::export` and `scope::literal_defaults` are... | move | 2 |
| G5 | `project::*` directives are a grammar rule | partial | 3 |
| G6 | `#:md("...")` is a grammar rule that only parses... | move | 4 |
| G7 | `#:Type(number)` accepts only numbers and only pr... | partial | 4 |
| G8 | Which nodes accept an attribute is fixed by the g... | move | 2 |
| G9 | Impl forms are told apart by spelling | move | 9 |
| G10 | The sign is part of the number token | keep | kept |
| G11 | The string token accepts any escape, and the anal... | partial | 4 |
| G12 | Reserved words, and one contextual word | keep | kept |
| G13 | Operators, holes and fixed-lowering syntax | keep | kept |
| G14 | Bracket literals | keep | kept |
| A1 | The recognized attribute names are a closed list... | move | 2 |
| A2 | Where each attribute may appear is hardcoded at t... | move | 2 |
| A3 | `meta::doc` takes only a Markdown literal, and th... | move | 2 |
| A4 | `compiler::primitive("hook")` binds a type to a R... | partial | 1 |
| A5 | `compiler::display` is read only by a test | move | 1 |
| A6 | `compiler::intrinsic("hook")` and the signature t... | move | 1 |
| A7 | `contract::calls_in_place(slot, count:)` | partial | 3 |
| A8 | `contract::implies(when:, condition:)` | partial | 3 |
| A9 | `collection::default_storage(Type)` | move | 3 |
| A10 | `scope::import` semantics | move | 3 |
| A11 | `scope::operations` semantics | move | 3 |
| A12 | `scope::export` and the prelude | partial | 3 |
| A13 | `scope::literal_defaults` | partial | 1 |
| A14 | `project::package` and `project::dependency`, and... | partial | 3 |
| A15 | The trust boundary: bundled and host modules | partial | 3 |
| P1 | Twelve numeric scalars | keep | kept |
| P2 | `Bool`, `Unit`, `Never`, `Any` | keep | kept |
| P3 | `String`, `Text`, `Path` | keep | kept |
| P4 | Nine collection storage primitives | partial | 6 |
| P5 | `Entry<K, V>` | move | 6 (verify; done in #138) |
| P6 | Hook strings are semantic tags | move | 8 |
| P7 | `throw` and the `Report` special case | partial | 8 |
| P8 | `try` and `try_report` | move | 8 |
| P9 | `is<T>` and `not` | partial | 3 |
| P10 | Callback `throws` propagation | move | 8 |
| P11 | Library types found by name | partial | 1 |
| P12 | Key-bound operations per storage | move | 6 |
| P13 | A bodiless callable means intrinsic or host | partial | 1 |
| L1 | Numeric literals: defaults, explicit targets, ranges | partial | 4 |
| L2 | String literals | partial | 4 |
| L3 | `true`, `false` and `()` | keep | kept |
| L4 | Bracket literals pick their storage by context | partial | 6 |
| L5 | Construction goes through `FromElements` and `Fro... | partial | 9 |
| L6 | Constant and literal patterns | partial | 1 |
| O1 | Operations are declared in `nv`, with two compile... | partial | 1 |
| O2 | Operations and traits as bounds, and operations t... | partial | 6 |
| O3 | Prelude mechanics | partial | 3 |
| O4 | The hardcoded identities | partial | 1 (prelude row in 3) |
| O5 | Module and package identity | keep | kept |
| O6 | Receivers and `self` | keep | kept |
| O7 | Synthesized callables | partial | 7 |
| O8 | Naming rules enforced as errors | move | 10 |
| C1 | `if`, `while` and binding conditions | keep | kept |
| C2 | `match` | keep | kept |
| C3 | `for` | partial | 1 |
| C4 | `defer` | keep | kept |
| C5 | Jumps, lambdas and in-place calls | keep | kept |
| C6 | Pipelines, composition, holes and implicit parame... | keep | kept |
| C7 | Mutation and places | keep | kept |
| C8 | Effects: `throws`, `effects`, `suspend`, bounds | keep | kept |
| C9 | `Self`, initializers and variant shorthand | keep | kept |
| C10 | Declaration-level rules that look like lints | partial | 10 |
| T1 | Attribute-name completion | move | 3 |
| T2 | Inner-directive completion | move | 3 |
| T3 | Hover topics for keywords and attributes | partial | 5 |
| T4 | Contract text in signatures | move | 5 |
| T5 | Hand-written diagnostics for broken directives | move | 2 |
| T6 | Highlight queries | move | 2 |
| T7 | Top-level item lists in three places | move | 10 (bug fix in 1) |
| T8 | Built-in type hover re-parses the bundle | move | 1 |
| T9 | Code actions that write directive text | partial | 3 |
| T10 | Diagnostic codes are compiler-owned strings | partial | 10 |
| B1 | `attribute` declarations and their bootstrap | keep | kept |
| B2 | The compile-time evaluator and the callable kinds | keep | kept |
| B3 | Source-aware literal parameter types | keep | kept |
| B4 | Typed entity references: `ParamRef`, `TypeRef`, `... | partial | 3 |
| B5 | Derive: an empty `impl` that synthesizes members | partial | 7 |
| B6 | Reflection and retention | partial | 5 |
| B7 | String interpolation lowering | keep | kept |
| B8 | The string family and type-prefixed literals | move | 4 |
| B9 | `Equatable` and `Hashable` traits | move | 6 |
| B10 | The `lint`, `diagnostic`, `tooling`, `reflect` an... | move | 10 |
| B11 | Compiler-recognized callables named in the docs | partial | 8 |
| B12 | Loaders, searchers, CodeObject imports and packag... | partial | 4 |
| B13 | The `#=` and `#!` prefixes | keep | kept |

Totals: PR 1: 11, PR 2: 9, PR 3: 16, PR 4: 7, PR 5: 3, PR 6: 6, PR 7: 2, PR 8: 5, PR 9: 2, PR 10: 5,
kept: 23. Sum: 89.

## How to work

### Setup

```sh
git fetch origin
git switch -c magic/01-lang-items origin/main
mise install
mise run build && mise run test        # baseline must be green before you change anything
mise run bench:incremental             # record the baseline numbers
```

If the checkout has uncommitted changes you did not make, stop and work in a fresh clone or a
`git worktree` instead. Never stash, reset or commit someone else's changes.

### Commands

| Task | Command |
| --- | --- |
| Build | `mise run build` |
| All tests | `mise run test` |
| CLI tests | `mise run test:cli` |
| Lint and format | `mise run lint`, `mise run fmt` |
| Regenerate the parser | `cd crates/tree-sitter-nieve && tree-sitter generate --abi 14` |
| Tree-sitter tests | `cd crates/tree-sitter-nieve && tree-sitter test` |
| Bless the corpus snapshot | `NIEVE_BLESS=1 cargo test -p nieve_session corpus` |
| Editor queries | `mise run nvim:test` |
| Site | `mise run site:build` |
| Incremental bench | `mise run bench:incremental` |

Check `mise tasks` once at the start; if a task name changed upstream, use the new one and note it
in the first PR description.

### Stack workflow

1. Create the stack on the first branch, then add each next branch on top as you start it:
   `gh stack init`, then `gh stack add magic/02-annotation-grammar`, and so on. Run
   `gh stack --help` first; follow its flags if they differ from these names.
2. Commit in small steps. Each commit builds. The last commit of each branch passes the full test
   suite.
3. Publish with `gh stack submit` as drafts. Never use a flag that marks PRs ready.
4. To fix an earlier PR, switch to its branch, commit there, then `gh stack sync` to rebase the
   branches above it. Re-run the tests on every branch the rebase touched.
5. When `main` moves, `git fetch origin` and `gh stack sync`, then re-run the tests.
6. Commit messages and PR descriptions use plain technical language and no personal names. Each
   PR description has: the item ids it closes, a summary of changes, "Decisions taken" (open
   decisions with the option chosen), test evidence, and bench numbers before and after.

### Order of work inside each PR

1. Write or change the `examples/` files that show the new behaviour.
2. Add the `nv` declarations.
3. Change the Rust code until the examples behave, then delete the old table or rule.
4. Bless the corpus snapshot and review every changed line.
5. Update `docs/` and `docs/reference/`.
6. Run build, tests, lint, tree-sitter tests (if the grammar changed), `nvim:test` and
   `site:build` (if highlighting changed), and the bench.

### What to report back

After each PR, and once for the whole stack at the end:

- The PR number, URL, branch and draft status.
- The item ids closed, checked against the [coverage table](#coverage-table).
- The test commands run and their results, and the bench numbers before and after.
- The open decisions taken, with the option chosen, and any decision you had to add.
- Anything you could not finish, with the reason. An item that is not finished is reported as
  open, never silently moved to a later PR.
