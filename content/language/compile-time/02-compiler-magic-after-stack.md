# Compiler magic after the removal stack

A second pass over the inventory in [00-compiler-magic.md](00-compiler-magic.md), taken after the
ten-PR stack planned in [01-magic-removal-pr-stack.md](01-magic-removal-pr-stack.md) merged. It
records what happened to each of the 89 items, lists the new compiler magic the stack introduced,
and checks which defaults were taken for the 21 open decisions. User-side tests of declared
attributes are in [03-user-attributes-test.md](03-user-attributes-test.md).

## Basis and conventions

- **Code read.** `origin/main` at `017ce1d` (merge of PR #149), checked out read-only in the
  `nieve-magic-audit` worktree. The stack is PR #139, PR #140 and PR #142 to PR #149, merged
  together. The first inventory was taken at `05c0333` and the plan started from `a2fdc24`.
- **Path shorthand.** Same as `00`: `grammar.js` is `crates/tree-sitter-nieve/grammar.js`, `syntax/`
  is `crates/nieve_syntax/src/`, `analysis/` is `crates/nieve_analysis/src/`, `sem/` is
  `analysis/semantic/`, `lsp/` is `crates/nieve_lsp/src/` and `nv/` is
  `crates/nieve_core_lib/nv/src/`. Line numbers shifted a lot, so evidence names functions and
  constants first and gives line numbers only where they help.
- **Statuses.**
  - **done** means the item was removed or moved into `nv` as planned. For a `partial` verdict in
    `00`, the planned thin core may remain and the item still counts as done.
  - **partial** means part of the planned move landed and a planned part did not.
  - **present** means the item is still there essentially unchanged.
  - **kept** means kept by design, one of the 23 `keep` items.
  - **changed shape** means the old magic is gone but a different special case replaced it.
- **Verification.** The binary was built from the worktree (`cargo build --bin nieve`) and driven
  with `nieve check` and `nieve lsp ...`. Nothing was committed.

## Summary

| Group | Items | done | partial | present | kept | changed shape |
| --- | --- | --- | --- | --- | --- | --- |
| 1. Grammar and lexer | 14 | 9 | 1 | 0 | 4 | 0 |
| 2. Attributes and namespaces | 15 | 8 | 6 | 0 | 0 | 1 |
| 3. Primitives and intrinsics | 13 | 10 | 0 | 0 | 3 | 0 |
| 4. Literals | 6 | 5 | 0 | 0 | 1 | 0 |
| 5. Operations and resolution | 8 | 5 | 1 | 0 | 2 | 0 |
| 6. Control flow and lowering | 10 | 2 | 0 | 0 | 8 | 0 |
| 7. Tooling and language server | 10 | 6 | 4 | 0 | 0 | 0 |
| 8. Planned batches | 13 | 4 | 4 | 0 | 5 | 0 |
| Total | 89 | 49 | 16 | 0 | 23 | 1 |

There are also 15 new items (N1 to N15), listed in [New magic](#new-magic-introduced-by-the-stack).

What stands out:

- **The surface moved, the bootstrap stayed.** Every attribute now has a declaration in
  `nv/lang/*.nv`, the grammar has one `#[path(args)]` form, and intrinsic signatures are written
  once. Behind that, the attributes that change name resolution (`scope::import`, `export`,
  `operations`), the documentation attribute and `meta::targets` each still have a dedicated Rust
  reader that matches spellings and syntax shapes (A10, N2, N3, N6).
- **Roles are strings at the use site.** `#[compiler::lang("role")]` replaced name lookups, but
  the role strings are compared in about 15 files rather than resolved once into one enum
  (N8). 76 distinct roles are declared in `nv`.
- **Only the bundled package can make scope effects.** A user package can declare an attribute
  with exactly the `scope::import` signature, and completion works, but it cannot bring names into
  scope. That needs a `compiler::lang` role, the `LangItems` permission and a module under
  `lang::` (N6, N12). See `03`.
- **The analyzer grew by 44%.** `analysis/` went from 27,226 lines in 63 files (`05c0333`), and
  28,168 at `a2fdc24`, to 39,105 lines in 80 files. About 7,500 lines are the new mechanism: the
  evaluator (`eval/`, 913), `sem/resolve/annotation.rs` (1,189), `sem/resolve/evaluation.rs`
  (1,072), `sem/resolve/derive.rs` (609), `sem/scope.rs` (371), `sem/lang.rs` (467),
  `sem/attributes.rs` (462), `sem/contracts/schema.rs` (320), `sem/lints.rs` (302),
  `db/attributes.rs`, `db/reflection.rs` and `db/evaluation.rs` (722),
  `syntax/annotation_argument.rs` (400) and the generated-code driver `code.rs` (287). Less magic
  did not mean less compiler.
- **Opening the on-disk core library reports permission errors.** `nieve check
  crates/nieve_core_lib/nv/src/lang/scope.nv` gives nine "this package lacks the trusted
  permission required by the compiler attribute" errors and one "the package name `nv` is reserved
  for the bundled package" error. The copy is analyzed as a user package because bundle identity is
  decided by path (N11). A fix is in progress on a separate branch, so this audit only records it.

## 1. Grammar and lexer

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| G1 | The attribute argument shape is closed | move | 2 | done |
| G2 | `scope::import` is a grammar rule | move | 3 | done |
| G3 | `scope::operations` is a grammar rule | move | 2 | done |
| G4 | `scope::export` and `scope::literal_defaults` | move | 2 | done |
| G5 | `project::*` directives are a grammar rule | partial | 3 | partial |
| G6 | `#:md("...")` is a grammar rule | move | 4 | done |
| G7 | `#:Type(number)` accepts only numbers | partial | 4 | done |
| G8 | Which nodes accept an attribute is fixed | move | 2 | done |
| G9 | Impl forms are told apart by spelling | move | 9 | done |
| G10 | The sign is part of the number token | keep | kept | kept |
| G11 | The string token accepts any escape | partial | 4 | done |
| G12 | Reserved words, and one contextual word | keep | kept | kept |
| G13 | Operators, holes and fixed-lowering syntax | keep | kept | kept |
| G14 | Bracket literals | keep | kept | kept |

- **G1, done.** `grammar.js` has one `_annotation_contents` rule, a `module_path` name and an
  optional ordinary `argument_list`, shared by `annotation` and `inner_annotation`. Arguments are
  checked against the declared parameters in `sem/resolve/annotation.rs`.
- **G2, G3, G4, done.** No `module_import`, `core_directive` or scope tokens remain in the grammar
  or in `editors/nvim/queries/nieve/highlights.scm`. The forms are overloads of `pub attribute` in
  `nv/lang/scope.nv`. `scope::literal_defaults` is gone, replaced by roles (A13). Their semantics
  are A10 to A12.
- **G5, partial.** Manifests use the shared annotation grammar, and `project::package` and
  `project::dependency` are declared in `nv/lang/project.nv`. The manifest is still read by the
  syntactic bootstrap in `syntax/project.rs` (`directive`, `permission_list`,
  `workspace_argument`, `manifest_member`), which spells `package`, `dependency`, `permissions`,
  `LangItems`, `Intrinsics`, `source:` and `workspace()` in Rust. See N10.
- **G6, done.** The `#:md(...)` rule is gone. `typed_literal` is a general `#:Target(args)` form,
  and `md` is a `pub literal md(_ source: TextLiteral) -> Markdown` in `nv/text.nv`. The
  type-prefixed form `Markdown "..."` is the new `typed_text` rule. The documentation snippet still
  writes `#:md("")` (N3).
- **G7, done.** Numeric typed literals call `pub literal Int8(...)` to `Float64(...)` in
  `nv/num.nv`, each marked `#[compiler::lang("numeric_literal")]`. Ranges are checked in `nv`
  through the `literal.integer_fits` intrinsic. Range text no longer lives in `sem/literals.rs`.
- **G8, done.** `repeat($.annotation)` now appears on parameters, statements, lambdas, fields,
  variants, match arms, impls and every declaration. The checker accepts each one by
  `meta::targets`. Hover on a lambda-attached attribute returns nothing (see `03`).
- **G9, done.** One `impl_declaration` (`impl Subject for Target`). The resolver decides whether
  the subject is a trait or an operation, so lowercase and uppercase names both work.
  `inherent_impl` (`impl T { ... }`) is still a separate form, which is syntax.
- **G10, G12, G13, G14, kept.** Unchanged. Keyword hover topics in `syntax/lib.rs`
  (`keyword_documentation`) are still a table, which is fine for syntax.
- **G11, done.** The lexer is unchanged. Decoding moved behind the `literal.decode_text`
  intrinsic, called by `pub literal String(...)` in `nv/text.nv`. Invalid escapes are errors
  (`sem/literals.rs` `string_escape_error`, code `SyntaxStringEscape`).

## 2. Attributes and namespaces

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| A1 | The recognized attribute names are a closed list | move | 2 | partial |
| A2 | Where each attribute may appear is hardcoded | move | 2 | done |
| A3 | `meta::doc` takes only a Markdown literal | move | 2 | changed shape |
| A4 | `compiler::primitive("hook")` | partial | 1 | done |
| A5 | `compiler::display` is read only by a test | move | 1 | done |
| A6 | `compiler::intrinsic("hook")` and the signature table | move | 1 | done |
| A7 | `contract::calls_in_place` | partial | 3 | done |
| A8 | `contract::implies` | partial | 3 | done |
| A9 | `collection::default_storage(Type)` | move | 3 | partial |
| A10 | `scope::import` semantics | move | 3 | partial |
| A11 | `scope::operations` semantics | move | 3 | partial |
| A12 | `scope::export` and the prelude | partial | 3 | done |
| A13 | `scope::literal_defaults` | partial | 1 | done |
| A14 | `project::package`, `project::dependency`, discovery | partial | 3 | partial |
| A15 | The trust boundary | partial | 3 | partial |

- **A1, partial.** Ordinary attributes resolve through declarations (`sem/resolve/annotation.rs`,
  `visible_names` and the attribute catalog). Three spellings are still compared in Rust:
  `compiler::lang`, `compiler::intrinsic` and `compiler::primitive` (`sem/core.rs`
  `TYPE_ATTRIBUTES`, `INTRINSIC_ATTRIBUTES`, `annotation`; `sem/lang.rs` `ATTRIBUTE`). That is the
  planned bootstrap (S2). `meta::targets` and `meta::doc` also have spelling-based readers, which
  were not planned (N2, N3).
- **A2, done.** Targets come from `#[meta::targets([...])]` on each declaration, checked by
  attachment. The `AttributeTarget` enum is in `nv/lang/meta.nv`.
- **A3, changed shape.** `Markdown` is a struct in `nv/text.nv` and `meta::doc` is declared with
  `#[compiler::lang("documentation")]`. But documentation keeps its own reader,
  `DocumentationSignature` in `sem/attributes.rs`. It accepts only a declaration in a `lang::`
  module, decides the argument by the parameter type's spelling (`"Markdown"` or `"String"`), builds
  three spellings (`meta::doc`, `nv::meta::doc`, `nv::lang::meta::doc`), and has a separate
  completion branch and duplicate check (N3).
- **A4, done.** 18 types keep `compiler::primitive`. `Primitive` in `sem/types.rs` has the 12
  numeric scalars, `Vec`, `Any`, `Bool`, `Never`, `String` and `Unit`. `Text`, `Path` and eight
  storages left the enum.
- **A5, done.** `compiler::display` and `Primitive::display` are gone. Display names are generated
  by `analysis/build.rs` (`primitive_display_name`) from the aliases with the `default_integer`,
  `default_fractional` and `preferred_unsigned` roles (N9).
- **A6, done.** `valid_hook` and `valid_collection_hook` are gone. `sem/core.rs` keeps
  `INTRINSIC_NAMES`, a sorted list of 65 hook names with no signatures. The `nv` declaration is the
  signature. 55 distinct hooks are used by `nv`.
- **A7, A8, done.** Both are `pub attribute` declarations in `nv/lang/contract.nv` with
  `ParamRef`, `CallCount`, `Outcome` and `TypeTest`. `sem/contracts/schema.rs` reads the role of
  each declaration and enum case. The proof engine is the planned thin core. Two leftovers:
  `contracts/schema.rs` recognizes `is<T>` and `negated` by the hook strings `contract.is` and
  `contract.negated` (also `sem/core.rs` `is_contract_constructor`), and it finds function-type
  contracts by matching `meta::targets` and the case name `FunctionType` in syntax.
- **A9, partial.** `collection::default_storage(_ storage: TypeRef)` is declared with a role. Its
  argument is read by `Modules::type_attribute` in `sem/module.rs`, which requires an
  `Expr::Name` in the syntax tree instead of reading the evaluated `TypeRef` value (N7).
- **A10, partial.** The surface is six `scope::import` overloads in `nv/lang/scope.nv`, using
  `ModuleRef`, `#[refs::within(module)]`, `Vec<TypeRef>` and `Vec<CallableRef>`, plus
  `CodeObject` forms for loaders. The semantics are still a bootstrap in `sem/scope.rs`:
  `ScopeSchema::new` reads only modules whose name starts with `lang::`, picks the selector by the
  spelling of the parameter type (`"Vec"` or `"String"`), and `ModuleSelection` passes
  `members: Vec<Text>` as names. `ModuleSelection::store` then writes a synthetic value into the
  attribute table. PR #142 says so in its description. See N6.
- **A11, partial.** Same bootstrap as A10, role `scope_operations`.
- **A12, done.** `nv/prelude.nv` is marked `#![compiler::lang("prelude")]` and uses the declared
  `scope::export`. Detection is `sem/lang.rs` `is_prelude`.
- **A13, done.** The literal defaults are the roles `default_integer`, `default_fractional`,
  `default_elements` and `default_entries`, read in `sem/builtins.rs` (`LiteralDefault`).
- **A14, partial.** The attributes are declared, permissions included
  (`permissions: Vec<Permission> = []`). Discovery (`analysis/package.rs`, `package.nv`, `src/`) and
  the hand-written manifest parser in `syntax/project.rs` remain, so the signature is written twice
  (N10).
- **A15, partial.** Trust is now a permission in `project::package`, honored only for bundled and
  registered host origins (D10). Bundle identity is still decided by path
  (`sem/core.rs` `module_at_path`, `DEVELOPMENT_PATHS`, `cached_module`) and by the reserved root
  `nv`, which causes the on-disk copy bug (N11).

## 3. Primitives and intrinsics

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| P1 | Twelve numeric scalars | keep | kept | kept |
| P2 | `Bool`, `Unit`, `Never`, `Any` | keep | kept | kept |
| P3 | `String`, `Text`, `Path` | keep | kept | kept |
| P4 | Nine collection storage primitives | partial | 6 | done |
| P5 | `Entry<K, V>` | move | 6 | done |
| P6 | Hook strings are semantic tags | move | 8 | done |
| P7 | `throw` and the `Report` special case | partial | 8 | done |
| P8 | `try` and `try_report` | move | 8 | done |
| P9 | `is<T>` and `not` | partial | 3 | done |
| P10 | Callback `throws` propagation | move | 8 | done |
| P11 | Library types found by name | partial | 1 | done |
| P12 | Key-bound operations per storage | move | 6 | done |
| P13 | A bodiless callable means intrinsic or host | partial | 1 | done |

- **P1, P2, P3, kept.** Ranges moved to the `literal` declarations (G7). `true` and `false` are the
  constants `TRUE` and `FALSE` in `nv/core.nv` with roles `bool_true` and `bool_false`. `Text` and
  `Path` are plain structs.
- **P4, done.** Only `Vec` remains in `Primitive`. The other storages are bodyless trusted generic
  types analyzed as `Type::Opaque` with `when` constraints (D12).
- **P5, done.** No `Primitive::Entry`. `Entry` is a lang item (role `entry`), and PR #145 added the
  regression test for the `Entry` pattern.
- **P6, done.** PR #147 reports that `rg '"control\.' crates/nieve_analysis/src/semantic` finds only
  the name list. Hooks now select an evaluator implementation (`eval/intrinsic.rs`
  `Intrinsic::from_hook`), which is the planned role. The contract hooks in A7 are the leftover.
- **P7, P8, done.** `throw` has a `Report<E>` overload marked `#[op::most_specific]`. `try` and
  `try_report` are ordinary effect-polymorphic signatures using `effect E`, `errors_of(E)` and
  `without_errors(E)` in `nv/control.nv`. `Report` is found by `LangItem::Report`.
- **P9, done.** `is` and `not` keep intrinsics, and `not` carries
  `#[contract::implies(when: .Returned(true), condition: negated(value))]`.
- **P10, done.** `FunctionInfo::handles_callback_errors` in `sem/model.rs` asks whether the
  function's effect clause masks the callback's effect projection. No intrinsic identity is used.
- **P11, done.** `LangItem` in `sem/lang.rs` (27 type roles plus five reference kinds) replaces the
  name lookups. A missing role is reported as "missing bundled lang item".
- **P12, done.** Storages declare `Equatable`, `Hashable` or `Ordered` key bounds. The
  per-storage key check is gone.
- **P13, done.** `sem/core.rs` `bodyless_kind`: a bodyless function is an intrinsic if its hook is
  in `INTRINSIC_NAMES` and the package has the `Intrinsics` permission, a host function in a host
  module, and an error otherwise (`Code::InvalidIntrinsic`). This is the planned thin rule.

## 4. Literals

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| L1 | Numeric literals: defaults, explicit targets, ranges | partial | 4 | done |
| L2 | String literals | partial | 4 | done |
| L3 | `true`, `false` and `()` | keep | kept | kept |
| L4 | Bracket literals pick their storage by context | partial | 6 | done |
| L5 | Construction through `FromElements` and `FromEntries` | partial | 9 | done |
| L6 | Constant and literal patterns | partial | 1 | done |

- **L1, done.** Defaults are roles (A13). Explicit targets and ranges are `literal` callables (G7).
- **L2, done.** `pub literal String(...)` with role `default_text_literal` decodes through
  `literal.decode_text`.
- **L3, kept.** Boolean literals are roles (P2).
- **L4, done.** `default_elements` and `default_entries` roles plus `collection::default_storage`.
  The `default_storage` argument is still read from syntax (A9).
- **L5, done.** `FromElements` and `FromEntries` are lang items, and conformances come from the
  general impl table (PR #148).
- **L6, done.** Constant patterns call the equality operation by role
  (`operation_role_name(OperationRole::Equals)` in `sem/resolve/patterns.rs`). `Report` patterns use
  `LangItem::Report`.

## 5. Operations and resolution

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| O1 | Operations are declared, with two compiler-owned rules | partial | 1 | partial |
| O2 | Operations the compiler calls itself | partial | 6 | done |
| O3 | Prelude mechanics | partial | 3 | done |
| O4 | The hardcoded identities | partial | 1 | done |
| O5 | Module and package identity | keep | kept | kept |
| O6 | Receivers and `self` | keep | kept | kept |
| O7 | Synthesized callables | partial | 7 | done |
| O8 | Naming rules enforced as errors | move | 10 | done |

- **O1, partial.** The owner rule is still compiler-owned and got wider in PR #139: an operation's
  declaring package and its receiver's declaring package both supply default overloads
  (`sem/operations.rs`, `default_provider: modules.same_package(...)`). The plan expected the rule
  to be declared.
- **O2, done.** `equals` and `less_than` are callable roles, and `equals` is linked to
  `Equatable` by `#[op::provided_by(Equatable)]` (D14).
- **O3, done.** See A12.
- **O4, done.** A search for `nv::` path strings in `analysis/` finds only the diagnostic module
  root (`sem/lints.rs` `DOMAIN_MODULES`) and the namespace rewriting in N4. The reserved root `nv`
  remains (N11).
- **O5, O6, kept.** Unchanged.
- **O7, done.** The memberwise initializer is declared as `derive::memberwise` in
  `nv/lang/derive.nv`, an intrinsic with role `memberwise_initializer`.
- **O8, done.** `constant_name` is a declared `.Warn` diagnostic in
  `nv/lang/diagnostics/semantic.nv` and can be changed with `lint::allow`. The check is still
  `sem/constant_name.rs` `is_valid`. The reserved package name `nv` is still an error.

## 6. Control flow and lowering

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| C1 | `if`, `while` and binding conditions | keep | kept | kept |
| C2 | `match` | keep | kept | kept |
| C3 | `for` | partial | 1 | done |
| C4 | `defer` | keep | kept | kept |
| C5 | Jumps, lambdas and in-place calls | keep | kept | kept |
| C6 | Pipelines, composition, holes and implicit parameters | keep | kept | kept |
| C7 | Mutation and places | keep | kept | kept |
| C8 | Effects: `throws`, `effects`, `suspend`, bounds | keep | kept | kept |
| C9 | `Self`, initializers and variant shorthand | keep | kept | kept |
| C10 | Declaration-level rules that look like lints | partial | 10 | done |

- **C3, done.** `for` uses the roles `iterator`, `iterable` and `iterator_next`.
- **C8, kept.** The two bound names are roles (`non_suspending`, `infallible`). The effect algebra
  gained `errors_of` and `without_errors` (N14).
- **C10, done.** Only non-`.Error` diagnostics are lints. Duplicate-declaration and operation-shape
  rules stay errors, as PR #149 decided.

## 7. Tooling and language server

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| T1 | Attribute-name completion | move | 3 | done |
| T2 | Inner-directive completion | move | 3 | done |
| T3 | Hover topics for keywords and attributes | partial | 5 | partial |
| T4 | Contract text in signatures | move | 5 | partial |
| T5 | Hand-written diagnostics for broken directives | move | 2 | partial |
| T6 | Highlight queries | move | 2 | done |
| T7 | Top-level item lists in three places | move | 10 | done |
| T8 | Built-in type hover re-parses the bundle | move | 1 | done |
| T9 | Code actions that write directive text | partial | 3 | done |
| T10 | Diagnostic codes are compiler-owned strings | partial | 10 | partial |

- **T1, done.** Names come from `model.visible_attributes`, filtered by target
  (`analysis/syntax.rs` `attribute_completions`). Two special cases remain: the documentation
  branch (N3), and with an empty prefix, entries starting with `nv::` or `lang::` are hidden by
  spelling (N4).
- **T2, done.** `import_completion.rs` is gone. `syntax/annotation_argument.rs` `complete` works
  from the declared parameters, `refs::within` and the reference kind. The `scope::import` member
  list, which goes through the bootstrap, offers prelude callables, `Entry` and local functions that
  are not in the module (see `03`).
- **T3, partial.** Attribute hover reads the declaration and its `meta::doc`. Hover on a
  `project::` name still comes from `crates/nieve_docs` topics through `syntax/project.rs`
  `documentation`, which accepts only `package` and `dependency`.
- **T4, partial.** Declaration signatures render stored contract values
  (`sem/attribute_render.rs`, the loop over `attribute_values` in `sem/resolve.rs`).
  Function-type signatures still use `Contracts::render` in `sem/contracts.rs`, which writes the
  literal paths `contract::implies` and `contract::calls_in_place`.
- **T5, partial.** `syntax/attribute.rs` reports only generic shape errors ("expected an attribute
  name after `#[`"). `syntax/project.rs` still has per-name messages ("expected `package` or
  `dependency` after `project::`", "expected `source: workspace()` for the dependency").
- **T6, done.** No attribute names are left in `highlights.scm`.
- **T7, done.** `syntax/build.rs` generates the item list from `node-types.json`, and PR #149 checks
  it against the markdown fence list.
- **T8, done.** The language server uses the session database (`db/ide.rs`
  `builtin_type_documentation`). The old entry point `analysis/syntax.rs`
  `builtin_type_documentation`, which builds a fresh database and loads the bundle per call, is
  still public.
- **T9, done.** `sem/import_fix.rs` writes `#![{path}({module}, {label}: [{name}])]`, with path and
  label taken from `ScopeSchema::member_import`, so they follow the declaration.
- **T10, partial.** `Code` is generated from `nv/lang/diagnostics/*.nv` by `analysis/build.rs`.
  `nieve_syntax` still reports its four codes by spelling (`syntax/recovery.rs`,
  `syntax/project.rs`), guarded by a test. The language server matches code strings to choose
  code actions (`lsp/server/code_action.rs` for `immutable_receiver` and `constant_name`;
  `lsp/server/documents.rs` for `unknown_module`, `unknown_function` and `private_member`).

## 8. Planned batches

| Item | Title | Verdict | PR | Status |
| --- | --- | --- | --- | --- |
| B1 | `attribute` declarations and their bootstrap | keep | kept | kept |
| B2 | The compile-time evaluator and the callable kinds | keep | kept | kept |
| B3 | Source-aware literal parameter types | keep | kept | kept |
| B4 | Typed entity references | partial | 3 | done |
| B5 | Derive: an empty `impl` that synthesizes members | partial | 7 | done |
| B6 | Reflection and retention | partial | 5 | partial |
| B7 | String interpolation lowering | keep | kept | kept |
| B8 | The string family and type-prefixed literals | move | 4 | partial |
| B9 | `Equatable` and `Hashable` traits | move | 6 | done |
| B10 | The `lint`, `diagnostic`, `tooling`, `reflect`, `capability` namespaces | move | 10 | done |
| B11 | Compiler-recognized callables named in the docs | partial | 8 | partial |
| B12 | Loaders, searchers, CodeObject imports, extensions | partial | 4 | partial |
| B13 | The `#=` and `#!` prefixes | keep | kept | kept |

- **B1, B2, B3, kept and built.** `attribute_declaration` is in the grammar. The evaluator is
  `eval/`, with `loader`, `searcher` and `literal` callable kinds. `TextLiteral`, `IntegerLiteral`
  and `NumberLiteral` are opaque lang types in `nv/lang/literals.nv`.
- **B4, done.** `ModuleRef`, `TypeRef`, `CallableRef`, `ParamRef` and `LintRef` are opaque lang
  types in `nv/lang/refs.nv`, exported by the prelude, with one resolution rule each
  (`sem/resolve/entity.rs`). `MemberRef` and `Path` references from `00` were not added;
  `CallableRef` covers members.
- **B5, done.** `#[derive::template] impl<T> Equatable for T` and the `Hashable` template in
  `nv/op.nv` loop over `reflect::fields<Self>()` and `reflect::variants<Self>()`. An empty
  `impl Hashable for Point {}` instantiates them. The typing of `reflect::get` inside a template is
  special (N13).
- **B6, partial.** `fields`, `variants`, `attributes<A>(of: TypeRef)` and `items_with<A>()` work at
  compile time. `items_with` finds only type declarations in the calling package, and
  `attributes(of:)` takes only a `TypeRef`, so values on functions, fields, variants, statements and
  modules cannot be read back. `meta::retention` is stored as a flag (`db/attributes.rs`
  `retention`) that nothing reads (N15).
- **B7, kept.** Not built. `StringBuilder` is a struct with `parts: Vec<String>` and no
  `interpolate` operation. The strings batch is on another branch.
- **B8, partial.** `Markdown`, `StringBuilder`, the `md` literal and `Type "text"` literals exist.
  `Char`, `Grapheme` and `Bytes` do not, and `Text` is still a wrapper struct.
- **B9, done.** `Equatable`, `Hashable: Equatable` and `Ordered: Equatable` are traits in
  `nv/op.nv`. `Hashable` declares `function hash(self) -> UInt`, as the plan wrote it. That differs
  from the `hash(self, into var hasher: Hasher)` shape discussed before the plan.
- **B10, done.** `lint`, `diagnostic`, `tooling`, `capability` and `reflect` are declared under
  `nv/lang/`. Lint levels are enforced. `capability::requires` and `tooling::embedded` are only
  stored (D19).
- **B11, partial.** `widen`, `convert`, `narrow` and `provide` are declared in `nv/control.nv`
  with roles and intrinsics. Their semantics beyond the signatures are not designed (D17).
- **B12, partial.** Loaders, searchers, named resources (`nv/lang/resources.nv`) and
  `scope::import` over a `CodeObject` work. Generated interfaces, `literals:` selectors and package
  extensions are out of scope (PR #143).
- **B13, kept.** `#=` was not added (D21).

## New magic introduced by the stack

| Id | What | Kind |
| --- | --- | --- |
| N1 | `compiler::lang`, `intrinsic` and `primitive` matched by spelling | expected bootstrap |
| N2 | `meta::targets` matched by three spellings and decoded from syntax | bootstrap, extra spellings |
| N3 | Documentation has its own signature reader and completion | special case |
| N4 | `nv::lang::<ns>` flattened to `<ns>::` and `nv::<ns>::` | spelling rule |
| N5 | Trusted-only means "declared in `nv::lang::compiler`" | path identity |
| N6 | The scope bootstrap | bootstrap path |
| N7 | Role attributes whose arguments are read from syntax | shape matching |
| N8 | Role strings dispatched at use sites | strings |
| N9 | `build.rs` re-reads `nv` by spelling | build-time bootstrap |
| N10 | The manifest parser duplicates `project::package` | duplicated signature |
| N11 | Bundle identity by path and by the root `nv` | path identity |
| N12 | Scope effects and overload preference are trusted-only | permission wall |
| N13 | `reflect::get` is typed specially inside derive templates | special case |
| N14 | Effect operators declared as attributes with no targets | shape oddity |
| N15 | Stored values the compiler fills in or never reads | unfinished |

- **N1. Bootstrap attributes by spelling.** `sem/core.rs` `annotation` finds an annotation by
  exact text, and `TYPE_ATTRIBUTES`, `INTRINSIC_ATTRIBUTES`, `sem/lang.rs` `ATTRIBUTE`,
  `sem/resolve.rs` (the permission table near `check_annotations` and `const_intrinsic`),
  `sem/records.rs` and `sem/builtins.rs` use it. Only the exact short spelling works, so
  `nv::lang::compiler::lang` or an alias would not. This is the S2 bootstrap the plan expected.
- **N2. `meta::targets`.** `sem/resolve/annotation.rs` `declared_targets` matches
  `"meta::targets" | "nv::meta::targets" | "nv::lang::meta::targets"` and accepts only a literal
  list of bare `.Case` shorthands. It does not use the evaluator. `sem/contracts/schema.rs` matches
  `"meta::targets"` again and looks for the case name `FunctionType`. S3 said `targets` must be read
  first. The three spellings and the second reader were not planned. Completion of
  `#[meta::targets([.` works only once the annotation is closed.
- **N3. Documentation bootstrap.** `sem/attributes.rs` `DocumentationSignature::declared`: the
  declaration must be in a `lang::` module, public, with one positional parameter whose type is
  spelled `Markdown` or `String`. It builds the names `<ns>::doc`, `nv::<ns>::doc` and
  `nv::lang::<ns>::doc`. `sem/core.rs` `check_documentation` enforces one per declaration, and
  `analysis/syntax.rs` `attribute_completions` has a separate branch that inserts `#:md("")`.
  `examples/semantics/invalid/attribute_declaration.nv` shows that a user cannot declare another
  documentation attribute.
- **N4. Namespace flattening.** `visible_names` in `sem/resolve/annotation.rs` strips
  `nv::lang::` and adds `nv::<ns>` and `<ns>` prefixes. `sem/scope.rs` and `sem/attributes.rs` build
  the same three names, and `sem/resolve.rs` strips `nv::lang::` to name stored contract values.
  User attributes get no equivalent: completion lists them three times (short name,
  `module::name` and `package::module::name`), while bundled ones are filtered by the `nv::` and
  `lang::` prefix check in `attribute_completions`.
- **N5. Trusted-only attributes.** `AttributeCompletion.trusted_only` is true when the declaring
  module's name equals `"nv::lang::compiler"` (`sem/resolve/annotation.rs`). The permission check
  that reports "this package lacks the trusted permission" is separate.
- **N6. The scope bootstrap.** `sem/scope.rs`: `Role::declared` matches the role strings
  `scope_import`, `scope_export` and `scope_operations`. `ScopeSchema::new` skips modules not under
  `lang::`, requires two parameters, picks the selector from the type spellings `Vec` and `String`,
  and indexes three spellings per declaration. `ScopeSchema::decode` reads arguments from syntax,
  and aliases also accept a bare identifier. `ModuleSelection` carries `module: Text` and
  `members: Vec<Text>`. `ModuleSelection::store` writes a synthetic `AttributeValue` with default
  retention and `value_type: None`. The completion leak in T2 comes from this path.
- **N7. Arguments read from syntax.** `Modules::type_attribute` (`sem/module.rs`) requires
  `Expr::Name` for `collection::default_storage` and `op::provided_by`.
  `within_parameters` (`sem/resolve/annotation.rs`) requires `Expr::Name` for `refs::within`. The
  manifest permission list is parsed in `syntax/project.rs`. None of these read the evaluated value.
- **N8. Role dispatch.** D1 asked for a closed role enum. `LangItem` and the callable-role enum in
  `sem/lang.rs` are closed, but attribute roles are compared as strings where they are used:
  `sem/scope.rs`, `sem/lints.rs` (`lint_allow`, `lint_warn`, `lint_deny`),
  `sem/contracts/schema.rs` (eight contract roles), `sem/builtins.rs`, `sem/attributes.rs`,
  `sem/records.rs`, `sem/operations.rs`, `sem/resolve.rs` (`most_specific_overload`,
  `comptime_function`), `sem/resolve/derive.rs`, `sem/resolve/annotation.rs` (`within`),
  `db/attributes.rs` (`attribute_retention`) and `sem/import_fix.rs`. `preferred_unsigned` is read
  only by `build.rs`, and `diagnostic_level` is declared but `build.rs` reads `diagnostic::level` by
  spelling.
- **N9. Build-time reader.** `analysis/build.rs` parses every bundled module and matches
  `compiler::primitive`, `compiler::lang`, the three numeric roles, `diagnostic::level`, an enum
  named `Level` with the cases `Allow`, `Warn`, `Deny` and `Error`, and the module prefix
  `lang::diagnostics::`. It generates `primitive_display_name` and the `Code` enum. It is F9
  working as planned, but it is a second reader of the same declarations.
- **N10. Duplicated manifest signature.** `nv/lang/project.nv` declares
  `package(_ name: Name, permissions: Vec<Permission> = [])` and
  `dependency(_ name: Name, source: DependencySource)`. `syntax/project.rs` re-implements both by
  hand. This is the "signature written twice" pattern that A6 removed for intrinsics.
- **N11. Bundle identity.** `sem/prelude.rs` `RESERVED_ROOT`, `db/graph.rs` (the reserved package
  name check), `sem/module.rs` (the `"nv"` package name and `resolve` for `nv::` paths) and
  `sem/contracts/schema.rs` all test the string `nv`. `sem/core.rs` `module_at_path` recognizes the
  bundle by build-time `DEVELOPMENT_PATHS` and by `.../nieve/core/<build>/src/<module>.nv`. Opening
  the on-disk copy loads it as a user package named `nv`, which is the permission bug.
- **N12. Trusted-only semantics.** Scope effects need a `compiler::lang` role (N6), and
  `#[op::most_specific]` (role `most_specific_overload`) reports "only a trusted package can
  declare this overload preference" in a user package (`sem/resolve.rs`). The trust rule (S6) is
  intended. The consequence is that no user attribute can introduce bindings (see `03`).
- **N13. Derive typing.** `reflect::get<T>(value, field) -> Any` is declared as returning `Any`.
  `sem/resolve/derive.rs` special-cases `Intrinsic::ReflectGet` and `Intrinsic::ReflectIsVariant`
  so that inside an instantiated template the result has the field's type and calls such as
  `.hash()` resolve. The same loop written outside a template sees `Any`.
- **N14. Effect operators as attributes.** `errors_of` and `without_errors` are declared in
  `nv/lang/effects.nv` as `pub attribute` with `#[meta::targets([])]` and a role, but they are used
  as type-level operators in signatures (`Result<T, errors_of(E)>`). The declaration exists only
  to carry the role.
- **N15. Values that are filled in or never read.** `meta::retention` is stored per value and
  only read by tests. The scope bootstrap stores values with no value type. The planned
  `reflect::attributes` coverage of those values was not checked by any test.

## Open decisions: what was taken

| # | Decision | Default in `01` | What landed |
| --- | --- | --- | --- |
| D1 | Lang-item spelling | `compiler::lang("role")`, closed enum | Spelling taken; enum partly (N8) |
| D2 | `Bool` as an enum | Keep primitive, roles | Taken; roles on `TRUE` and `FALSE` |
| D3 | Effect bound form | Marker traits with roles | Taken, in `nv/core.nv` |
| D4 | Namespace layout | `nv/src/lang/<ns>.nv` | Taken, plus `nv::<ns>::` spellings |
| D5 | Attribute target names | `AttributeTarget` enum | Taken, 20 cases |
| D6 | Attribute return values | Record, or body result | Taken (PR #140, PR #144) |
| D7 | Entity-ref resolution | One rule per role | Taken (`sem/resolve/entity.rs`) |
| D8 | Argument-dependent members | `#[refs::within(param)]` | Taken; earlier `ModuleRef` only |
| D9 | Contract argument spelling | `.Returned(true)`, `is<T>`, `negated` | Taken, plus `.ReturnedNormally` |
| D10 | Trust rule | `permissions:` for trusted origins | Taken; caused N11 bug |
| D11 | Loader resources | Salsa inputs | Taken |
| D12 | Opaque declared storages | `Type::Opaque` | Taken, with `when` constraints |
| D13 | Ordered key bound | `Ordered: Equatable` | Taken |
| D14 | `equals` to `Equatable` | `#[op::provided_by]` | Taken |
| D15 | Derive loop syntax | Plain `for`, unrolled | Taken, over fields and variants |
| D16 | Effect operators | Lang items | Taken, as attribute declarations (N14) |
| D17 | `convert`, `narrow`, `provide` | Declared by role | Taken |
| D18 | Diagnostic declaration form | `diagnostic` item kind | Taken |
| D19 | `capability` and `tooling` | Stored, not enforced | Taken |
| D20 | Retention default | `.Compile`; `.Runtime` marks | Taken; flag unread (N15) |
| D21 | The `#=` prefix | Not added | Taken |

All 21 defaults were taken. The deviations are in how D1 and D16 were built, not in the choice.
PR #139 did not list its decisions by number; D1 to D3 were confirmed from the code.

## What to do next

In order of how much user-facing magic each removes:

1. **Give scope effects a declared contract.** Replace `ScopeSchema` with a rule keyed on the
   attribute's return type, for example a `ScopeEffect` value built from `ModuleRef` and
   `Vec<CallableRef>`, so any package's attribute can import names and `ModuleSelection` carries
   resolved references instead of `Text` (N6, N12, A10, A11).
2. **Read role arguments from evaluated values.** `meta::targets`, `refs::within`,
   `default_storage`, `provided_by` and `meta::doc` should use the stored `ConstValue` instead of
   syntax shapes and type spellings (N2, N3, N7, A3, A9).
3. **Resolve roles once.** One closed enum for attribute roles too, resolved when the bundle is
   loaded, so use sites match on variants (N8).
4. **Make the manifest reader use the declaration** (N10, G5, A14) and decide bundle identity by
   origin rather than by path and the name `nv` (N11, A15). The second fixes the editor bug.
5. **Widen reflection** to functions, fields, variants and modules (B6). See `03`.
6. **Drop the `nv::<ns>::` spellings** and treat bundled and user attribute paths the same in
   completion (N4).
