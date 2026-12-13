# Compiler magic in Nieve

An inventory of everything the compiler, frontend, grammar or language server singles out by name
or by shape, instead of reading it from a declaration in the bundled `nv` package. It is the first
step of an effort to shrink that list. It names the magic and says what would replace it. It does
not design the replacements.

## Basis and conventions

- **Code read.** Live repository, `main` at `05c0333` (merge of PR 133), read through
  `git archive main`. The working tree was not touched. Paths are relative to the repository root
  and carry line numbers from that commit. The older snapshot at `588bfe5` was not used.
- **Path shorthand.** `grammar.js` is `crates/tree-sitter-nieve/grammar.js`. `syntax/` is
  `crates/nieve_syntax/src/`. `analysis/` is `crates/nieve_analysis/src/`. `sem/` is
  `analysis/semantic/`. `lsp/` is `crates/nieve_lsp/src/`. `nv/` is
  `crates/nieve_core_lib/nv/src/`. `docs/`, `examples/`, `editors/` and `site/` are at the
  repository root.
- **Control-flow batch.** The control-flow stack described in `control-flow/*.md` (`match`,
  `for`, `defer`, traits, collections, mutation, contracts) was written against `588bfe5`. It has
  since landed on `main`, so its items are marked shipped here, with the batch file named.
- **Planned.** Items that exist only in `docs/*.md` or in the attributes and strings discussion
  (derive templates, `\(expr, label:)` interpolation, `Sql "..."` literals, `#:md` and
  `#:Version`, `reflect::`, retention levels, `Equatable` and `Hashable`) are in section 8.
- **What counts as magic.** The compiler treats something specially because of its spelling
  (a string compared in Rust), its shape (a grammar rule or an argument pattern), or its bundled
  identity (a `nv::...` path looked up from Rust). General features such as overload resolution,
  generics or the effect algebra are not magic. A place where such a feature is wired to a fixed
  name is.
- **Verdicts.** `keep` means a true primitive or bootstrap that must stay compiler-known.
  `move` means the item can leave the compiler once the named feature exists. `partial` means a
  thin core stays and the rest moves.
- **Replacement features.** Each item cites the general feature that would absorb it:
- **F1.** Declared attributes: an `attribute` callable kind with typed parameters, overloads and
  `meta::targets`, over one general `#[path(args)]` grammar.
- **F2.** Typed entity references (`ParamRef`, `TypeRef`, `ModuleRef`, `MemberRef`, `LintRef`,
  `Path`) resolved by the parameter type at the call site.
- **F3.** Compile-time evaluation, `literal` callables and source-aware literal parameters.
- **F4.** Thin intrinsics (the declaration is the signature) and declared lang items.
- **F5.** Generic structs and traits for key bounds (`Equatable`, `Hashable`).
- **F6.** Effect-polymorphic callbacks, so `map` and `try` need no intrinsic identity.
- **F7.** One `impl` form, where a body-less impl means "synthesize".
- **F8.** Stored attribute values and reflection, so hover, docs, completion and diagnostics
  read declarations.
- **F9.** Tooling tables generated from the grammar and from `nv`, not written twice.

## How the compiler singles things out

There are three mechanisms, and most items below use one of them.

1. **By string.** Attribute names (`"meta::doc"`), hook strings (`"int64.add"`), diagnostic codes
   and type names (`"Report"`) are compared in Rust.
2. **By shape.** A grammar rule exists for one attribute, a name that starts with a capital letter
   means a trait, a bodiless function in a host module means a foreign call.
3. **By bundled identity.** Rust asks the resolver for `nv::iter::Iterator` or `nv::outcome::Report`
   and treats the answer as a language role.

The bundled `nv` package is already data for the type names, the prelude and the operation
families. The magic sits around that data: the closed `Primitive` enum, the hook-signature table,
six hardcoded attribute names, and a set of path and name lookups listed in item O4.

## Summary

There are 89 items, in eight groups. A verdict of `keep` means the item is a true primitive,
syntax or analysis that must stay in the compiler. For the planned items in section 8, it means
the planned design should stay as written.

| Group | Items | keep | move | partial |
| --- | --- | --- | --- | --- |
| 1. Grammar and lexer | 14 | 4 | 7 | 3 |
| 2. Attributes and namespaces | 15 | 0 | 8 | 7 |
| 3. Primitives and intrinsics | 13 | 3 | 5 | 5 |
| 4. Literals | 6 | 1 | 0 | 5 |
| 5. Operations and resolution | 8 | 2 | 1 | 5 |
| 6. Control flow and lowering | 10 | 8 | 0 | 2 |
| 7. Tooling and language server | 10 | 0 | 7 | 3 |
| 8. Planned batches | 13 | 5 | 3 | 5 |
| Total | 89 | 23 | 31 | 35 |

What stands out:

- **No attribute is declared in `nv`.** Six names are compared as strings, six more are grammar
  rules, and `nv/lang.nv` is a five-line comment that says so (A1). Attributes cannot attach to
  structs, enums, fields, parameters, statements, arms or lambdas, because the grammar has no slot
  (G8). `collection::default_storage` is an undocumented seventh (A9), and
  `lint`, `diagnostic` and `tooling` are named in `lang.nv` and implemented nowhere.
- **Every intrinsic signature is written twice.** `valid_hook` repeats each one as strings in Rust
  and checks it against the `nv` declaration (A6). `compiler::display` is read only by a test, and
  `Primitive` repeats every name three times (A4, A5). No backend in this checkout consumes the
  arithmetic or collection hooks.
- **Imports are an attribute with their own grammar, parser, pass, completion, quick fix and
  recovery** (G2, A10, T2, T5, T9). The member list is bare identifiers resolved by string. It is
  the clearest case for typed entity references.
- **Impl kind is chosen by capitalization.** `impl Name for T` is a trait if `Name` starts with an
  uppercase letter, otherwise an operation (G9).
- **The compiler knows about 20 library names** (O4), by short name in some places and full path in
  others, so shadowing can confuse them. A user function called `is` is matched by the contract
  decoder.
- **Tables are duplicated and have drifted.** Top-level item kinds are listed three times, and the
  markdown renderer's copy omits traits (T7). 134 diagnostic codes are bare strings (T10).
- **The control-flow batch adds little magic.** Its constructs are syntax and analyses. The magic it
  touches is the lang-item set of P11 and the effect bounds of C8.

## 1. Grammar and lexer

The tree-sitter grammar is the first place Nieve special-cases attribute names. Several `#![...]`
forms are separate rules with the attribute name spelled as a literal token.

### G1. The attribute argument shape is closed

- **What:** `#[name]` takes no arguments, one string, one `#:md("...")`, or a comma list of
  "contract arguments". A contract argument is an optional label (an identifier or the keyword
  `when`) and a value that is an identifier, a call, a `.Case` shorthand or a boolean. Lists,
  paths, numbers, typed literals and nested attribute calls are not accepted.
- **Where:** `grammar.js:67-79` (`annotation`, `contract_arguments`, `contract_argument`);
  `syntax/ast/lower.rs:170-198` turns the three shapes into `AnnotationContent::String`,
  `Markdown` or `Arguments`.
- **Status:** shipped. `docs/attributes.md` and `docs/typed_literals.md` describe a general model
  (`allow(_ lint: LintRef, reason: Markdown? = null)`, `examples: [#:md(...)]`) that the grammar
  cannot parse.
- **Why magic:** the accepted argument shape is chosen by the grammar for the hardcoded names, not
  by the attribute's parameter list. A new attribute cannot ask for a different shape.
- **Moves via:** F1 (one general argument grammar over expressions and typed literals, checked
  against the declared parameters), F2 for names that denote entities.
- **Verdict:** **move.** The grammar keeps one `#[path(args)]` form and loses every per-name rule.

### G2. `scope::import` is a grammar rule

- **What:** `#![scope::import(module::path, members: [a, b])]` is parsed by a rule that contains
  the tokens `scope`, `::` and `import`. Its selector is `members` or `types` followed by a list of
  bare identifiers, or `as: alias`. The module is a `module_path` of identifiers. The member list is
  untyped syntax.
- **Where:** `grammar.js:21-34` (`module_import`, `import_members`, `module_path`);
  `syntax/ast/lower.rs:136-168`; `syntax/recovery.rs:6-41` (extra diagnostics for empty
  selectors); `editors/nvim/queries/nieve/highlights.scm:16` (`scope`, `import`, `members`,
  `types` captured as keywords).
- **Status:** shipped. The module-level `#![meta::doc]` and the block-level `#![scope::import]`
  and `#![lint::allow]` in `docs/attributes.md:9`, `:15` and `:28-29` do not parse: `source_file`
  allows only the four directive kinds, and only before the first declaration (`grammar.js:13-18`).
- **Why magic:** an import is the one attribute with its own syntax tree, so every tool that sees an
  import (resolver, recovery, completion, quick fix) is written against that node and not against
  an attribute declaration.
- **Moves via:** F1 plus F2. `members` becomes a parameter of type `List<MemberRef>` and `module` a
  `ModuleRef`, resolved against the module argument.
- **Verdict:** **move.** This is the item behind the question of how `types: [...]` lists get
  typed. See A10.

### G3. `scope::operations` is a grammar rule

- **What:** `#![scope::operations(Provider, members: [name])]` activates an operation provider
  for a file. It has its own rule with the same selector shape as imports.
- **Where:** `grammar.js:36-39`; `syntax/ast/lower.rs:60` (lowered as an import-shaped item);
  semantics in A11.
- **Status:** shipped (`docs/modules.md:49-52`).
- **Why magic:** same as G2, with a second node kind to maintain.
- **Moves via:** F1, F2.
- **Verdict:** **move.**

### G4. `scope::export` and `scope::literal_defaults` are grammar rules

- **What:** the prelude is declared with `#![scope::export(nv::num, types: [...])]` and
  `#![scope::literal_defaults(integer: Int, fractional: Float, elements: Vec, entries: IndexMap)]`.
  The second form has fixed label order and a fixed set of labels.
- **Where:** `grammar.js:41-49` (`core_directive`); `syntax/ast/lower.rs:61-64`, `:127-134`;
  `nv/prelude.nv:2-10` is the only user.
- **Status:** shipped.
- **Why magic:** they exist only for one file, and the labels are the only way to tell the
  compiler which types default integer, fractional, element and entry literals.
- **Moves via:** F1 for the grammar. The data (prelude exports, literal defaults) is already in
  `nv`, so only the recognition moves. See A12 and A13.
- **Verdict:** **move.**

### G5. `project::*` directives are a grammar rule

- **What:** `#![project::package(name)]`, `#![project::dependency(name, source: workspace())]`.
  The rule has `package` and `dependency` as alternatives and a dedicated `workspace_source`
  node for `source: workspace()`. Manifests are ordinary `.nv` files that contain only these.
- **Where:** `grammar.js:51-64`; `syntax/project.rs:6-145` (hover, completion, directive
  extraction, error messages); `highlights.scm:55`.
- **Status:** shipped. `docs/modules.md:113-115` shows `version: #:Version(...)` and
  `git(...)` sources the grammar does not accept.
- **Why magic:** one attribute family with a private parser, private hover topics and private
  completion text.
- **Moves via:** F1, F2 (`Name`, `PackageRef`), F3 for `#:Version`.
- **Verdict:** **partial.** Finding `package.nv` and reading the package name must work before
  any `nv` declaration is analyzed (see P14 and A14), but the directive grammar can be the
  general one.

### G6. `#:md("...")` is a grammar rule that only parses inside an attribute

- **What:** `markdown_literal` is `#:` `md` `(` string `)`. It is an alternative of the
  `annotation` content only. It is not an expression, so `let text = #:md("x");` does not parse,
  and `#:Markdown("x")` does not parse anywhere.
- **Where:** `grammar.js:71`, `:81`; `syntax/ast/lower.rs:184-187`
  (`AnnotationContent::Markdown`); `sem/core.rs:112-119` (requires it for `meta::doc`);
  `syntax/attribute.rs:123-124` (completion text).
- **Status:** shipped. There is no `Markdown` type in `nv`. The value is a raw string literal
  tagged "markdown" in the AST.
- **Why magic:** the literal form, its name `md` and its result type exist only as a syntax-tree
  tag. `docs/typed_literals.md:114-115` plans `pub literal md(_ source: TextLiteral) -> Markdown`.
- **Moves via:** F3 (a `literal` callable declared in `nv`) and a real `Markdown` type in
  `nv::text`.
- **Verdict:** **move.**

### G7. `#:Type(number)` accepts only numbers and only primitive targets

- **What:** `numeric_literal` is `#:` identifier `(` integer-or-float `)`. The checker accepts
  only a bundled numeric primitive as the target.
- **Where:** `grammar.js:471-472`; `syntax/ast/lower.rs:607`; `sem/resolve.rs:3492-3504`
  (`number`), `:3635-3642`; `sem/literals.rs:3-55` (range and radix checks keyed on the hook
  strings `"int8"` to `"float64"`); `analysis/syntax.rs:34-70` (hover of the type
  name re-parses the bundle).
- **Status:** shipped; `docs/typed_literals.md:8` says the same.
- **Why magic:** typed literals work for exactly the types the compiler enumerates, with the
  range rules written in Rust.
- **Moves via:** F3. Each width becomes `pub literal Int8(_ source: IntegerLiteral) -> Int8
  throws ...`.
- **Verdict:** **partial.** The `#:Name(args)` call shape stays in the grammar. Numeric
  representation stays primitive (P1). Range checks and the target list move.

### G8. Which nodes accept an attribute is fixed by the grammar

- **What:** `repeat($.annotation)` appears only on `operation_declaration`, `type_declaration`,
  `operation_function`, `trait_declaration`, `trait_method`, `function_declaration` (so also
  functions inside impls), `inherent_impl` and function types. It does not appear on `struct`,
  `enum`, enum variants, fields, parameters, `operation_impl`, `trait_impl`, `collection_impl`,
  constants, statements, `match` arms, lambdas or initializers.
- **Where:** `grammar.js:83`, `:85`, `:91`, `:118`, `:127`, `:152`, `:165`, `:237`.
- **Status:** shipped. `docs/attributes.md:152-160` shows `meta::doc` on a parameter, which does
  not parse, and `:41-61` lists a target enum (`Parameter`, `Field`, `Variable`, `Block`, ...) the
  grammar cannot honor. `syntax/attribute.rs:87-116` offers contract attributes on
  `initializer_declaration`, which the grammar does not allow to carry one.
- **Why magic:** an attribute's target set is a property of the grammar, not of the attribute.
  `meta::targets` in the docs would be unenforceable.
- **Moves via:** F1 (annotations allowed before every item, field, parameter, statement, arm and
  lambda, with `meta::targets` checked against the declaration).
- **Verdict:** **move.**

### G9. Impl forms are told apart by spelling

- **What:** three overlapping rules parse `impl X for Y`. `operation_impl` requires every function
  to take a `self` receiver and a return type. `trait_impl` is the general form. `collection_impl`
  accepts only identifier names, no generics, associated types and a single constructor. The
  grammar declares conflicts between them. Lowering then decides operation versus trait by
  checking whether the last path segment of `X` starts with an uppercase letter, so
  `impl Equatable for T` that parses as an operation impl is rewritten into a trait impl.
- **Where:** `grammar.js:6-10`, `:88-96`, `:141-147`, `:160-162`; `syntax/ast/lower.rs:32-49`
  and `:245-250` (`trait_name`); `sem/resolve/collections.rs:26-74` (`collection_impl` accepts
  only the names `FromElements` and `FromEntries`); `sem/resolve/traits.rs:184-216`
  (`register_collection`).
- **Status:** shipped.
- **Why magic:** an operation named `Get` would be a trait, and a trait named `get` an
  operation. The `collection_impl` form is a second, restricted way to write what
  `nv/collections.nv:89` writes with the general form (`pub impl<T> FromElements for Vec<T>`).
  User structs use the restricted form (`docs/reference/syntax/collection.md:81`).
- **Moves via:** F7 (one `impl Name for T` form, with the kind of `Name` read from its declaration).
- **Verdict:** **move.**

### G10. The sign is part of the number token

- **What:** `integer` and `float` regexes start with `-?`. There is no unary minus, so `-5` is one
  token, and `0x`, `0b`, `0o` prefixes and `_` separators are lexical.
- **Where:** `grammar.js:468-469`.
- **Status:** shipped.
- **Why magic:** not special-cased by name, but source-aware literals (`IntegerLiteral`) will need
  exactly this lexeme preserved.
- **Moves via:** none needed.
- **Verdict:** **keep.** Lexical.

### G11. The string token accepts any escape, and the analyzer decides

- **What:** the lexer takes `"` then any run of non-quote characters or `\` plus any non-newline
  character. Escapes are checked later: `\"`, `\\`, `\n`, `\r`, `\t`, `\0` and `\u{1..6 hex}` are
  accepted, anything else is the diagnostic `nv::syntax::string_escape`, which is emitted by the
  analyzer although its code is in the `syntax` namespace. There are no multiline, raw or
  interpolated strings.
- **Where:** `grammar.js:470`; `sem/literals.rs:75-126`; callers `sem/resolve.rs:3506-3516` and
  `sem/core.rs:136-145` (attribute strings).
- **Status:** shipped. Raw, multiline, byte and interpolated forms are planned (B7, B8).
- **Why magic:** the escape table is Rust code, and attribute strings reuse it by a separate call.
- **Moves via:** F3 (`String`'s literal interpreter owns decoding, with `TextLiteral` spans).
- **Verdict:** **partial.** Tokenization stays lexical. Escape decoding can move last, at low value.

### G12. Reserved words, and one contextual word

- **What:** `reserved_keyword` lists `match for in while break continue return give defer trait
  effect effects suspend when as`. Other keywords are literal tokens inside rules. The grammar
  also aliases reserved words back to identifiers so recovery can name them. Separately, an
  argument written `label: default` is recognized in lowering by the identifier text `default`.
- **Where:** `grammar.js:463-466`; `syntax/ast/lower.rs:983` (`default`); `syntax/lib.rs:115-128`
  (keyword to hover topic); `highlights.scm:1-20`.
- **Status:** shipped.
- **Why magic:** keywords are true syntax. `default` is the one case of a name that is special in
  one position without being reserved.
- **Moves via:** none for keywords. `default` could become a real expression form.
- **Verdict:** **keep.**

### G13. Operators, holes and fixed-lowering syntax

- **What:** `|>` and `>>` chains, `$` (partial hole), `$$` (pipeline topic), `$0`, `$1`
  (implicit lambda parameters), `&` (reference argument), `.Name` (variant shorthand), `Self {}`
  (field construction), trailing lambdas, and `label:` loops. There are no infix arithmetic or
  comparison operators.
- **Where:** `grammar.js:334-357`, `:441-458`.
- **Status:** shipped.
- **Why magic:** these are the language's syntax. Their lowering to calls and lambdas is fixed and
  uses no `nv` name (see C6).
- **Moves via:** none.
- **Verdict:** **keep.**

### G14. Bracket literals

- **What:** `[a, b]`, `[k: v]`, `[:]` and `Type [...]` (a type name directly before a bracket
  list). The shape of the contents picks the construction trait: key-value entries mean
  `FromEntries`, anything else means `FromElements`.
- **Where:** `grammar.js:474-480`; `syntax/ast/lower.rs:616`; semantics in L5.
- **Status:** shipped (control-flow 08).
- **Why magic:** the syntax is general, but there is no way for a type to opt into new bracket
  shapes (see B7 for `Sql "..."` with a type prefix).
- **Moves via:** none for the syntax.
- **Verdict:** **keep.** Semantics are L5 and L6.

## 2. Attributes and namespaces

`nv/lang.nv:1-5` is a comment that lists eight attribute namespaces and says "the frontend still
recognizes these attributes directly". That comment is accurate. This section lists what the
frontend recognizes and where.

### A1. The recognized attribute names are a closed list of strings

- **What:** the frontend accepts exactly these attribute names. `meta::doc` and `nv::meta::doc`.
  `compiler::primitive`, `compiler::display` and `compiler::intrinsic`. `contract::calls_in_place`
  and `contract::implies`, plus their `nv::contract::` spellings. `collection::default_storage`.
  `scope::*` and `project::*` exist only as grammar rules (G2 to G5). Any other name on a
  declaration is the error `nv::semantic::annotation`, "attribute is not supported on this
  declaration".
- **Where:** `syntax/attribute.rs:7-17`; `sem/contracts.rs:11-16`; `sem/core.rs:104-147`
  (`check_annotations`); `sem/records.rs:342-355`.
- **Status:** shipped. Namespaces named in `nv/lang.nv:1-2` but not implemented: `lint`,
  `diagnostic`, `tooling`. Implemented but not listed there or in `docs/attributes.md:86-89`:
  `contract`, `collection`. `docs/attributes.md:91-98` also proposes `reflect` and `capability`.
- **Why magic:** the list is the whole attribute system. `lang.nv` is an empty placeholder, so
  there is no declaration for any name above.
- **Moves via:** F1. Each name becomes an `attribute` declaration in `nv::lang`.
- **Verdict:** **move.** Only the bootstrap in S3 (the substrate section) stays.

### A2. Where each attribute may appear is hardcoded at three call sites

- **What:** type declarations in the bundle may carry `compiler::primitive` and `compiler::display`.
  Functions may carry the two contracts, and a bodiless function in the bundle also
  `compiler::intrinsic`. Operations may carry only `meta::doc`. Trait declarations and inherent
  impls are never validated: an unknown attribute on a trait is accepted silently, and
  `meta::doc` on a trait is read by nothing.
- **Where:** `sem/resolve.rs:571` (types), `:871-875` (functions); `sem/operations.rs:83`
  (operations); `sem/records.rs:342` (the only read of a trait's attributes).
- **Status:** shipped.
- **Why magic:** the targets are a Rust argument (`allowed: &[&str]`), not part of an attribute's
  declaration. The completion code keeps a second copy of the same lists
  (`syntax/attribute.rs:87-116`), which already disagrees about initializers (G8).
- **Moves via:** F1 (`meta::targets` on the declaration, one checker).
- **Verdict:** **move.**

### A3. `meta::doc` takes only a Markdown literal, and there is no Markdown type

- **What:** at most one `meta::doc` per declaration, and its argument must be the `#:md("...")`
  tag (G6). The text is decoded with the string-literal decoder and stored as a documentation
  string keyed by the declaration. Hover reads that string back.
- **Where:** `sem/core.rs:112-119` (checks), `:149-158` (`documentation`); read at
  `sem/resolve.rs:584`, `:1621`, `sem/operations.rs:99`, `:114`, `sem/builtins.rs:86`;
  `syntax/attribute.rs:24-51` (hover on the attribute name).
- **Status:** shipped. `docs/attributes.md:153-160` plans `returns:`, parameter docs and
  `meta::since`.
- **Why magic:** the documentation attribute is the one the whole toolchain knows by name. It is
  also the first attribute that needs a typed parameter (`Markdown`).
- **Moves via:** F1 (a declared `attribute doc(_ text: Markdown)` with overloads), F3 (`Markdown`),
  F8 (hover and docs read the stored value).
- **Verdict:** **move.**

### A4. `compiler::primitive("hook")` binds a type to a Rust enum variant

- **What:** a bodiless `type` in the bundle names a hook string, and the compiler looks the string
  up in `Primitive::ALL`. An unknown hook panics at startup. A type alias in the same module
  (`Int` for `Int64`) inherits the hook of its target.
- **Where:** `nv` use sites in `nv/num.nv:5-51`, `nv/core.nv:4-21`, `nv/text.nv:4-18`,
  `nv/fs.nv:5`, `nv/collections.nv:46-342` (29 declarations); Rust at `sem/types.rs:18-48`
  (enum), `:51-81` (`ALL`), `:84-123` (`from_hook`, `hook`), `sem/builtins.rs:63-100`.
- **Status:** shipped.
- **Why magic:** the declaration is only a label. The enum in Rust is the real definition, and every
  name appears three times (the `nv` hook, `hook()`, and `display()`).
- **Moves via:** F4 (a declared lang item whose identity is the declaration, not a string table).
- **Verdict:** **partial.** A small set of true primitives must stay compiler-known (see S1). The
  string-keyed enum and its three tables can go.

### A5. `compiler::display` is read only by a test

- **What:** the attribute overrides how a primitive prints in diagnostics and hover. `Int` and
  `UInt` print under their alias names, not `Int64` and `UInt64`.
- **Where:** `sem/types.rs:138-171` (`Primitive::display`, the hardcoded copy);
  `sem/builtins.rs:184-186` (the only reader, inside `#[cfg(test)]`); `syntax/attribute.rs:12`
  (completion).
- **Status:** shipped, but inert: the declaration is never consulted at run time.
- **Why magic:** the declared value and the real value live in two places, and a test keeps them
  equal.
- **Moves via:** F4 (display name read from the declaration).
- **Verdict:** **move.**

### A6. `compiler::intrinsic("hook")` and the signature table

- **What:** a bodiless function in the bundle names a hook, and `valid_hook` checks the function's
  parameters, result type and `throws` against a table written as strings in Rust, for example
  `"int64.add"` requires `(Int, Int) -> Int`. There are 41 distinct hooks and 85 uses. Collection
  hooks (`collection.size`, `.get`, `.push`, ...) have a second, structural checker. A bodiless
  function whose hook does not validate is `nv::semantic::invalid_intrinsic`.
- **Where:** `sem/core.rs:185-280` (`valid_hook`), `:282-376` (`valid_collection_hook`);
  `sem/resolve.rs:908-922`, `:1784-1798`; `sem/contracts/proof.rs:29` (a validated hook makes a
  bundled function trusted); `syntax/attribute.rs:14`.
- **Status:** shipped. No backend in this checkout executes the arithmetic, string or collection
  hooks. Their only consumer is the signature check. The control hooks have real semantics (P6).
- **Why magic:** every intrinsic signature is declared twice, once in `nv` and once as strings in
  Rust, and the compiler checks the two against each other.
- **Moves via:** F4 (the `nv` declaration is the signature, the hook is only a host entry
  point), F6 for the hooks that exist to carry effects.
- **Verdict:** **move.** An intrinsic needs a name and a body-less declaration. It does not need a
  signature table.

### A7. `contract::calls_in_place(slot, count:)`

- **What:** a callable promises that a function-typed parameter runs in place, with a count:
  `.ExactlyOnce`, `.AtMostOnce`, `.AtLeastOnce` or `.Unknown`. The first argument is the parameter
  name, resolved against the callable's own parameters. The proof pass uses the contract to decide
  whether a lambda argument may `return`, and to check invocation counts.
- **Where:** `grammar.js:75-79` (argument shape, G1); `sem/contracts.rs:210-254` (`decode`),
  `:265-304`; `sem/contracts/proof.rs:98-122`; used in `nv/control.nv:7`, `:12`.
- **Status:** shipped (control-flow 12, 13).
- **Why magic:** a contract is an attribute whose argument is a `ParamRef` and an enum case. The
  decoder is hand-written for these two names, with its own diagnostics
  (`nv::contract::invalid_contract`).
- **Moves via:** F1, F2 (`ParamRef`, so completion lists the callable's parameters),
  F8 (the proof pass reads stored contract values by type, not by name).
- **Verdict:** **partial.** The proof logic stays in the compiler. The attribute declaration and
  argument decoding move.

### A8. `contract::implies(when:, condition:)`

- **What:** a callable states that a return outcome implies a type test on a parameter, for
  example `when: returned(true), condition: is<T>(value)`. The vocabulary `returned(true)`,
  `returned(false)`, `returned_normally()` and the call `is<T>(name)` is recognized by the callee
  spelling, with `is` also matched as `nv::control::is`.
- **Where:** `sem/contracts.rs:306-362`, `:364-390` (callee text compared at `:377`);
  `sem/resolve/narrowing.rs:258-307` (`record_implications`); completion text at
  `syntax/attribute.rs:130-134`.
- **Status:** shipped. A user function named `is` would be matched by the same spelling.
- **Why magic:** a small expression language (`returned`, `returned_normally`, `is`) is parsed in
  Rust with no declaration behind it.
- **Moves via:** F1, F2 (`ParamRef`, `TypeRef`), F3 (the argument is a compile-time value of an
  `Outcome` enum and a `TypeTest` struct declared in `nv`).
- **Verdict:** **partial.** Narrowing stays. The syntax of the condition moves.

### A9. `collection::default_storage(Type)`

- **What:** a collection trait names the concrete type that a literal builds when the context
  expects the trait: `List` and `Collection` build `Vec`, `Set` builds `IndexSet`, `Map` builds
  `IndexMap`. The argument is a bare identifier, stored as text, and looked up later in the bundled
  type index.
- **Where:** `nv/collections.nv:3`, `:9`, `:20`, `:23`; `sem/records.rs:342-355`;
  `sem/types.rs:209`; read at `sem/resolve/collections.rs:176-179` and `:381-384`.
- **Status:** shipped. Not documented in `docs/attributes.md` or any plan, and absent from
  `nv/lang.nv`, the completion lists and `check_annotations`.
- **Why magic:** it is an attribute only a trait in the bundle can use, with a name-typed argument
  that has no type (a `TypeRef` in disguise), and nothing validates it.
- **Moves via:** F1, F2 (`TypeRef<Self>` argument, checked to implement the trait).
- **Verdict:** **move.**

### A10. `scope::import` semantics

- **What:** `members: [...]` binds public functions and operations of a module. `types: [...]` binds
  public types, including bundled ones by their module-qualified path. `as: alias` binds a module
  name. Resolution of the module path, visibility, conflicts and unknown members all produce
  diagnostics from Rust: `nv::semantic::unknown_module`, `unknown_member`, `private_member`,
  `import_conflict`, `import_outside_package`.
- **Where:** `sem/imports.rs:12-117` (members); `sem/records.rs:431-470` (types);
  `sem/module.rs:335-380` (aliases and `resolve`), `:402-433`; `sem/operations.rs:123-156` (a member
  that names an operation).
- **Status:** shipped. The `members` and `types` lists are bare identifiers, not typed values: the
  checker looks each one up by string in whichever table the selector chose.
- **Why magic:** an import is attribute-shaped data (a module reference and a list of names inside
  it) processed by a dedicated pass. The member list gets completion and errors only because
  the pass and `analysis/syntax/import_completion.rs` exist.
- **Moves via:** F1, F2 (`ModuleRef` plus `List<MemberRef>`, where the element type depends on the
  first argument), F8.
- **Verdict:** **move.** This is the first test of whether F2 is sufficient (see section S3).

### A11. `scope::operations` semantics

- **What:** a file activates an operation provider with `members: [name]`. The compiler checks that
  the provider supplies the in-scope operation, and records `(operation, provider)` as enabled for
  the file. Operations from a provider that is not activated do not apply.
- **Where:** `sem/operations.rs:289-327` (`activate`, diagnostic
  `nv::semantic::operation_activation`), `:70-121` (`collect`); `docs/modules.md:136-170`.
- **Status:** shipped.
- **Why magic:** same as A10: a second import-shaped directive with its own pass.
- **Moves via:** F1, F2.
- **Verdict:** **move.**

### A12. `scope::export` and the prelude

- **What:** `nv/prelude.nv` lists what every file sees by default. The compiler finds the module by
  the literal names `"prelude"` and `"nv::prelude"`, copies exported callables into every file's
  family table, and keeps type exports in the bundled type index. Local declarations shadow
  prelude names with a warning.
- **Where:** `nv/prelude.nv:2-9`; `sem/builtins.rs:36-60`; `sem/prelude.rs:26-43`, `:46-98`;
  `sem/resolve.rs:855-866`; `sem/operations.rs:165`.
- **Status:** shipped. The prelude contents are already declarative `nv` data.
- **Why magic:** the data is declared, but the directive and the module name that carry it are
  special. User packages cannot define a prelude.
- **Moves via:** F1 (`scope::export` as an ordinary attribute, `ModuleRef` for the source).
- **Verdict:** **partial.** "The module the compiler loads implicitly" stays a lang item (S2).

### A13. `scope::literal_defaults`

- **What:** the prelude tells the compiler that integer literals default to `Int`, fractional to
  `Float`, element literals to `Vec` and entry literals to `IndexMap`.
- **Where:** `nv/prelude.nv:10`; `grammar.js:45-47`; `sem/core.rs:88-92`;
  `sem/builtins.rs:101-117`; used at `sem/resolve.rs:3635-3636`,
  `sem/resolve/collections.rs:169-173`, `sem/resolve/patterns.rs:229`.
- **Status:** shipped. The four roles and their labels are fixed.
- **Why magic:** four lang items spelled as an attribute with fixed labels.
- **Moves via:** F4 (declared lang items: `lang::default_integer`, and so on) or F3 (a `literal`
  default for each literal syntax).
- **Verdict:** **partial.** The roles stay. The special syntax goes.

### A14. `project::package` and `project::dependency`, and manifest discovery

- **What:** a package is a directory with `package.nv`. Its name is read from
  `#![project::package(name)]`. Source files live under `src/` and `test/`. A directory with
  `workspace.nv` groups packages. `dependency(name, source: workspace())` adds an edge. The
  package name `nv` is reserved. Name discovery has a text fallback that scans lines for
  `#![project::package(` when the manifest does not parse.
- **Where:** `analysis/package.rs:11-61` (`package.nv`, `src/`, `test/`), `:90-112` (name, with the
  text fallback at `:99-107`); `analysis/db/graph.rs:14-21` (six diagnostic codes), `:64-65`
  (directive names), `:168` (reserved `nv`); `crates/nieve_session/src/discovery.rs:15`
  (`workspace.nv`); `syntax/project.rs:50-74`.
- **Status:** shipped. `docs/modules.md:113-115` plans `version:` and `git(...)` sources.
- **Why magic:** manifests are attribute lists, but their reader is handwritten and runs before any
  attribute machinery could. This is the real bootstrap problem.
- **Moves via:** F1, F3 for typed fields (`Version`, `Name`).
- **Verdict:** **partial.** File names, the directory layout and "read the manifest before
  analysis" stay. The directive vocabulary can be declared.

### A15. The trust boundary: bundled and host modules

- **What:** a module is "bundled" when it is one of the eleven files of `nv`, by index or by file
  path. Only bundled modules may use `compiler::*` attributes, may declare bodiless functions that
  validate as intrinsics, and are always importable. A module is "host" when a loaded host
  package supplies it. Host modules may declare bodiless functions without a hook.
- **Where:** `crates/nieve_core_lib/src/lib.rs:7-55` (module table, in analysis order);
  `sem/core.rs:160-183` (`module_at_path`: any path ending in
  `.../nieve/core/<build>/src/<module>.nv` counts as the bundle); `sem/module.rs:303-310`,
  `:382-395`, `:436-450`; `sem/resolve.rs:568-570`, `:870-873`, `:908-911`.
- **Status:** shipped.
- **Why magic:** trust is decided by path and module index, so the language has no way to say "this
  package may define lang items" for any package other than `nv`.
- **Moves via:** F4 (a lang-item capability checked on a package, not on the name `nv`).
- **Verdict:** **partial.** Some package must be trusted. The check should be a declared
  permission, not a name.

## 3. Primitives and intrinsics

The closed enum `Primitive` has 29 variants. Everything else in this section is a name the
compiler looks up, or a signature it checks, to give those variants behavior.

### P1. Twelve numeric scalars

- **What:** `Int8` to `Int128`, `UInt8` to `UInt128`, `Float32`, `Float64`. `Int`, `UInt`, `Float`
  and `Byte` are plain aliases in `nv`. Only `Int` (that is, `Int64`) has operations: add,
  subtract, divide, multiply, less_than, equals and hash. The other eleven scalars have no
  arithmetic yet.
- **Where:** `nv/num.nv:4-65` (declarations and aliases), `:67-106` (operations);
  `sem/types.rs:19-30`; range rules at `sem/literals.rs:27-39` (G7).
- **Status:** shipped.
- **Why magic:** the representation of a scalar cannot be declared in the language. The width table
  for literal range checking is a second copy keyed by the hook string.
- **Moves via:** F3 for the range table (each width declares its own literal), F4 for identity.
- **Verdict:** **keep** the twelve as true primitives. The range table moves (G7).

### P2. `Bool`, `Unit`, `Never`, `Any`

- **What:** `Bool` is the type of conditions and guards and of `true` and `false`. `Unit` is the
  type of `()` and of blocks with no tail. `Never` is the type of expressions that do not return,
  and every flow check treats it as a bottom type. `Any` is the parameter type of `is` and the only
  type that accepts every value.
- **Where:** `nv/core.nv:3-22`; `sem/types.rs:41-47`; `sem/resolve.rs:3645-3646` (literals),
  `:3629` (never propagation); `sem/resolve/patterns.rs:97`, `:215-223`, `:441`;
  `sem/core.rs:244` (`is` takes `Any`); coverage at `sem/resolve/patterns/coverage.rs:34-37`,
  `:179-183`.
- **Status:** shipped.
- **Why magic:** conditions, literals, flow termination and exhaustiveness are wired to these four
  by identity. A user type cannot be a condition.
- **Moves via:** none for `Never` and `Unit`. `Bool` could become an enum with two variants
  declared in `nv`, with `true` and `false` as lang-item variants (F4), which would also remove
  the special `Constructor::Bool` in coverage checking.
- **Verdict:** **keep** `Never`, `Unit`, `Any`. **partial** for `Bool`.

### P3. `String`, `Text`, `Path`

- **What:** `String` is the type of every quoted literal. `Text` is "a built-in name reserved for
  text" with no operations and no literal. `Path` is declared in `nv/fs.nv` with no operations
  and no literal.
- **Where:** `nv/text.nv:3-29`, `nv/fs.nv:4-6`; `sem/resolve.rs:3515`; `sem/types.rs:44-46`.
- **Status:** shipped. `Text` and `Path` are placeholders. `docs/attributes.md` and the strings
  discussion plan a `String` family (B8).
- **Why magic:** `String` is the literal target (L2). `Text` and `Path` occupy enum variants for
  names nothing uses.
- **Moves via:** F3 for the literal target.
- **Verdict:** **keep** `String`. **move** `Text` and `Path` out of the enum until they have
  behavior.

### P4. Nine collection storage primitives

- **What:** `Vec`, `Deque`, `LinkedList`, `HashSet`, `IndexSet`, `TreeSet`, `HashMap`, `IndexMap`,
  `TreeMap`. Each is a `Primitive` variant. Arity (one or two type parameters) is the hardcoded
  `collection_arity`. Their methods are bodiless functions with `collection.*` hooks (53 intrinsics
  in that file) checked by a structural validator. The checker special-cases `Vec`, `Deque` and
  `LinkedList` for `concat` and `get(at:)`, and `Vec` alone for `push`.
- **Where:** `nv/collections.nv:60-360`; `sem/types.rs:31-39`, `:125-136`;
  `sem/core.rs:282-376`.
- **Status:** shipped (control-flow 08 to 10).
- **Why magic:** a storage type is a generic container with a few methods. Nothing here needs a
  compiler enum variant, apart from the one the literal builds (L5).
- **Moves via:** F5 (generic structs over a small container intrinsic), F4.
- **Verdict:** **partial.** Keep `Vec` as the one sequence primitive that `FromElements` takes. Move
  the other eight, and `collection_arity`, into `nv`.

### P5. `Entry<K, V>`

- **What:** the item type of a map. It is a primitive with two type parameters, pattern-matched as
  `Entry(key:, value:)`, and the checker builds `Entry<K, V>` when validating `from_entries`.
  `nv/collections.nv:45` documents it as "a key-value pair with fields `key: K` and `value: V`".
- **Where:** `nv/collections.nv:45-47`; `sem/types.rs:40`; `sem/resolve/patterns.rs:468-480`;
  `sem/resolve/patterns/coverage.rs:34`, `:184`, `:242`; `sem/core.rs:317`, `:331`.
- **Status:** shipped.
- **Why magic:** it is a two-field generic struct that patterns and field access treat specially.
- **Moves via:** F5 (generic struct), so patterns treat it like any struct.
- **Verdict:** **move.**

### P6. Hook strings are semantic tags

- **What:** besides validation (A6), these hook strings change how the compiler treats a call.

| Hook | Compiler behavior | Where (`sem/`) |
| --- | --- | --- |
| `control.try`, `control.try_report` | deferred block | `resolve.rs:487`, `:1799`, `:1864` |
| `control.throw` | `Report` payload typing | `resolve.rs:5094` |
| `result.or_throw` | `Report` payload typing | `resolve.rs:5100` |
| `control.is`, `control.not` | narrowing facts | `resolve.rs:5113-5120` |
| `control.try`, `is`, `not` | contract proof | `contracts/proof.rs:501-510`, `:754` |
| `option.map`, `result.map`, `result.map_err` | callback throws | `model.rs:120` |

- **Status:** shipped. Hooks `int64.*`, `string.*`, `bool.*`, `option.*`, `report.*` and
  `collection.*` have no compiler behavior beyond the signature check.
- **Why magic:** behavior is attached to a string that happens to be on a declaration, so a user
  function with the same hook would not work and a rename in `nv` breaks the compiler silently.
- **Moves via:** F6 for `map` and `or_throw`, F4 for the rest (P7 to P10 below).
- **Verdict:** **move,** one by one as P7 to P10.

### P7. `throw` and the `Report` special case

- **What:** `throw<E>(_ error: E) -> Never throws E` is an intrinsic. When the argument is a
  `Report<E>`, the call throws the inner `E` instead of `Report<E>`. `result.or_throw` does the
  same for `Result<T, Report<E>>`. `Report` is looked up by its short name, and patterns refuse to
  destructure it.
- **Where:** `nv/control.nv:1-3`; `sem/resolve.rs:506-516` (`report_payload`, finds `Report` by
  `type_named("Report")`), `:5094-5105`; `sem/resolve/patterns.rs:595-601`;
  `sem/resolve/patterns/coverage.rs:203-205`; `nv/outcome.nv:54-77`.
- **Status:** shipped.
- **Why magic:** a library enum is treated as a lang item by name, and `throw` has overload-like
  behavior the signature does not express.
- **Moves via:** F4 (declared lang item for `Report`) and an overload
  `throw<E>(_ report: Report<E>) -> Never throws E`, which `docs/effects.md:71-73` already plans.
- **Verdict:** **partial.** `Report` as a lang item may stay. The `throw` special case moves into an
  overload.

### P8. `try` and `try_report`

- **What:** they take a block that is not evaluated as an ordinary argument. The compiler types the
  block in a handler frame, collects the errors it may throw, and returns `Result<T, E>` (or
  `Result<T, Report<E>>`). Error types are the union of what the block throws.
- **Where:** `nv/control.nv:5-13`; `sem/resolve.rs:1853-1936` (`call_deferred`);
  `sem/resolve.rs:1793-1802` (a hook makes the contract decoder accept a deferred slot);
  `sem/contracts/proof.rs:747-757`; the exit binding of `defer` builds `Result` the same way
  (`sem/resolve/defer.rs:62-70`).
- **Status:** shipped (control-flow 06, 07).
- **Why magic:** the signature `function try<T, E>(_ action: T) -> Result<T, E>` says that the
  argument is a value `T`, but the compiler treats it as a deferred computation whose error type
  becomes `E`.
- **Moves via:** F6. `docs/effects.md:74-86` sketches it: `try<T, effect E>` takes the action as a
  trailing lambda and returns `Result<T, errors_of(E)>` with `effects without_errors(E)`. That needs
  effect parameters and two effect operators (`errors_of`, `without_errors`) that the compiler would
  still own.
- **Verdict:** **move.**

### P9. `is<T>` and `not`

- **What:** `is<T>(_ value: Any) -> Bool` records a type test that refines `value` in the true
  branch, and in the false branch by exclusion. `not` swaps the branches. Both feed the narrowing
  tables and the contract proof.
- **Where:** `nv/control.nv:15-21`; `sem/resolve.rs:5112-5120`;
  `sem/resolve/narrowing.rs:54-80`, `:204-257`; `sem/contracts/proof.rs:500-510`.
- **Status:** shipped (control-flow 11).
- **Why magic:** narrowing is a compiler analysis. The declaration ties the analysis to a function.
- **Moves via:** F1, F8 with a `#[contract::implies]` on a declared `Bool` function. `not` becomes
  an ordinary function that carries an implication contract.
- **Verdict:** **partial.** `is<T>` stays an intrinsic (a runtime type test). `not` and narrowing
  consumption move to contracts.

### P10. Callback `throws` propagation

- **What:** for `option.map`, `result.map` and `result.map_err`, the function's own `throws` is
  computed from the callback argument's `throws`.
- **Where:** `sem/model.rs:116-122`; used at `sem/resolve.rs:447-460` and `:5088`, and in
  `sem/inference.rs:267-288`.
- **Status:** shipped.
- **Why magic:** effect polymorphism over a callback should be written in the signature.
- **Moves via:** F6 (a `throws E` that names the callback's effect).
- **Verdict:** **move.**

### P11. Library types found by name

- **What:** the compiler looks these up by a short or qualified string: `Option`, `Result` (also
  `Result` when building a `defer` exit and a `try` result), `Report`, `CollectionIterator`,
  `Iterator`, `Iterable`, their associated effect `Next` and method `next`, `FromElements`,
  `FromEntries` and the `nv::op::equals` operation (L7).
- **Where:** `sem/core.rs:305-370`; `sem/resolve.rs:510`, `:1924`, `:1934`;
  `sem/resolve/defer.rs:63-65`; `sem/resolve/iteration.rs:105-108`, `:152-155`;
  `sem/resolve/collections.rs:33-34`, `:346-352`; `sem/resolve/traits.rs:191-196`.
- **Status:** shipped. They are ordinary declarations in `nv` (`nv/outcome.nv:3-52`,
  `nv/iter.nv:3-15`, `nv/collections.nv:34-51`).
- **Why magic:** a role (for example "the result type of `try`") is attached to a library name.
  Some of the lookups are by short name and so depend on the prelude, and others use the full path.
- **Moves via:** F4 (declared lang items: `#[lang::result]`, `#[lang::iterator]`, ...).
- **Verdict:** **partial.** The roles stay. The strings become declared lang items.

### P12. Key-bound operations per storage

- **What:** a literal for `HashMap`, `IndexMap`, `HashSet` or `IndexSet` needs `equals` and
  `hash` on the key. `TreeMap` and `TreeSet` need `less_than`. The check is a hardcoded match on the
  `Primitive` and the operation names.
- **Where:** `sem/resolve/collections.rs:325-344` (`nv::semantic::collection_key_bound`).
- **Status:** shipped. The storage types' `impl` blocks in `nv` do not state the bound.
- **Why magic:** the bound belongs on the `FromElements` impl for each storage, as `when K: equals`
  plus `hash`, and then the ordinary bound checker would report it.
- **Moves via:** F5 (`Equatable` and `Hashable` traits as bounds, B10).
- **Verdict:** **move.**

### P13. A bodiless callable means intrinsic or host

- **What:** a function with no body must be one of: a trait method signature, a function in a host
  module, or a bundled function with a valid hook. Anything else is
  `nv::semantic::invalid_intrinsic`.
- **Where:** `sem/resolve.rs:908-922`; `sem/module.rs:448-450` (`host_module`).
- **Status:** shipped.
- **Why magic:** the meaning of "no body" depends on the module's origin, not on a declared kind.
- **Moves via:** F4 (an explicit `extern`-style marker or `#[host]`, so the rule reads the
  declaration).
- **Verdict:** **partial.**

## 4. Literals

The grammar items for literals are G6, G7, G10, G11 and G14. This section covers what the
resolver does with them.

### L1. Numeric literals: defaults, explicit targets, ranges

- **What:** an unsuffixed integer takes the type named by the prelude's `integer:` default, an
  unsuffixed fractional literal takes the `fractional:` default, and `#:Type(n)` takes `Type` if it
  is a numeric primitive. The checker enforces range and radix rules (hexadecimal, octal and binary
  integers only for integer targets, decimal only for floats, negative values only for signed
  targets) and reports `nv::semantic::numeric_literal`. An annotation never reinterprets a
  literal, so `let port: UInt16 = 8080;` is an error and the author writes `#:UInt16(8080)`.
- **Where:** `sem/resolve.rs:3492-3504`, `:3635-3642`; `sem/literals.rs:3-66`;
  `sem/resolve/patterns.rs:228-236` (integer patterns use the same default).
- **Status:** shipped (`docs/numeric_types.md:59-66`, `docs/typed_literals.md:8`).
- **Why magic:** the set of numeric targets and their ranges is Rust code keyed by hook strings.
- **Moves via:** F3 (per-width `literal` declarations over `IntegerLiteral` and `FloatLiteral`).
- **Verdict:** **partial.** The default roles stay (A13). The target table and ranges move.

### L2. String literals

- **What:** every quoted string has type `String`, after escape validation (G11).
- **Where:** `sem/resolve.rs:3506-3516`, `:3643`; `sem/literals.rs:75-126`.
- **Status:** shipped. Planned changes are B7 and B8.
- **Why magic:** the literal-to-type link is a hardcoded `Primitive::String`.
- **Moves via:** F3 (a default `literal` for the string syntax, named in the prelude).
- **Verdict:** **partial.** `String` stays a primitive (P3). Decoding moves.

### L3. `true`, `false` and `()`

- **What:** `true` and `false` have type `Bool`, `()` has type `Unit`. Both also have dedicated
  pattern forms.
- **Where:** `sem/resolve.rs:3645-3646`; `sem/resolve/patterns.rs:212-227`.
- **Status:** shipped.
- **Why magic:** see P2.
- **Moves via:** F4 if `Bool` becomes a declared enum.
- **Verdict:** **keep** `()`. **partial** for the booleans.

### L4. Bracket literals pick their storage by context

- **What:** `[a, b]` and `[k: v]` choose a storage type in this order: explicit type arguments
  (`Vec<Int> [..]`), a type prefix (`Set [..]`), the expected type (a concrete collection type, or a
  collection trait whose `default_storage` names the type), then the prelude's `elements:` and
  `entries:` defaults. A user struct with a `FromElements` or `FromEntries` conformance is also
  accepted. Element types are unified with holes and inferred. Key bounds are checked (P12). An
  unconstrained literal reports `nv::semantic::collection_inference`.
- **Where:** `sem/resolve/collections.rs:125-371`; `sem/types.rs:209` and A9 for
  `default_storage`.
- **Status:** shipped (control-flow 08).
- **Why magic:** the selection logic is the language rule. It reads `default_storage` (A9), the
  literal defaults (A13), and the closed storage enum (P4).
- **Moves via:** F4 (declared roles) and F5 (bounds on the impl).
- **Verdict:** **partial.** The inference algorithm stays. The inputs it reads become declarations.

### L5. Construction goes through `FromElements` and `FromEntries` found by path

- **What:** after choosing the storage, the compiler finds the conformance of
  `nv::collections::FromElements` or `FromEntries` for that storage and records a call to its
  constructor. User structs register the same traits through the special `collection_impl` form
  (G9), which synthesizes a `Vec<Element>` or `Vec<Entry<Key, Value>>` parameter.
- **Where:** `sem/resolve/collections.rs:345-369` (path string at `:351`);
  `sem/resolve/traits.rs:184-216`; `sem/resolve/collections.rs:26-122` (validation of the form).
- **Status:** shipped.
- **Why magic:** two trait names, their method names, their associated type names (`Element`, `Key`,
  `Value`) and the `Vec` parameter shape are fixed in Rust.
- **Moves via:** F4 (lang items for the two traits), F7 (the general impl form).
- **Verdict:** **partial.**

### L6. Constant and literal patterns

- **What:** unit, boolean and integer patterns are dedicated pattern forms with their own coverage
  constructors. A constant name in a pattern (an `UPPER_SNAKE` constant) is compared with the
  operation `nv::op::equals`, found by that literal path.
- **Where:** `sem/resolve/patterns.rs:212-236`, `:374-446` (path at `:402`);
  `sem/resolve/patterns/coverage.rs:34-37`, `:179-183`.
- **Status:** shipped (control-flow 03 to 05).
- **Why magic:** exhaustiveness needs to know which types have finitely many constructors. The
  `equals` lookup is a name.
- **Moves via:** F4 for the `equals` role. Exhaustiveness is an analysis and stays.
- **Verdict:** **partial.**

## 5. Operations and resolution

### O1. Operations are declared in `nv`, with two compiler-owned rules

- **What:** `nv/op.nv:1-26` declares nine operations (`add`, `subtract`, `divide`, `less_than`,
  `multiply`, `equals`, `concat`, `get`, `hash`). An `impl nv::op::name for T` adds an overload with
  `self` as the receiver. The compiler decides where an overload lives: for a builtin or applied
  type, the owner is the bundle's first file (`nv::op`), as if the bundle declared every
  overload on a builtin. There are no infix operators, so operations are ordinary calls.
- **Where:** `sem/operations.rs:70-121`, `:187-269` (the owner rule at `:219-224`);
  `nv/op.nv`; `nv/prelude.nv:8` (only four of the nine are exported by short name).
- **Status:** shipped (`docs/operations.md`).
- **Why magic:** the owner rule names "the bundle" as a special provider.
- **Moves via:** F4 (a declared coherence rule: "a package owns an operation or a type").
- **Verdict:** **partial.** Operations stay a language concept (they are not traits). The special
  owner moves to the general coherence rule.

### O2. Operations and traits as bounds, and operations the compiler calls itself

- **What:** `when T: equals` and `when T: Iterable<T>` are both constraints. The checker accepts an
  operation name or a trait. Rust also calls operations on its own initiative, by name: the key
  bounds of P12 (`equals`, `hash`, `less_than`), the `equals` of L6, and `concat` and `get` only
  through the hook validator (A6).
- **Where:** `sem/resolve/traits.rs:19-26`, `:1005-1030`; `sem/resolve/collections.rs:325-344`;
  `sem/resolve/patterns.rs:402`.
- **Status:** shipped.
- **Why magic:** the operation bound is general. The calls the compiler makes by name are not.
- **Moves via:** F5 (`Equatable`, `Hashable` and `Ordered` as bounds on the impls), F4.
- **Verdict:** **partial.**

### O3. Prelude mechanics

- **What:** see A12. Beyond the directive, the compiler seeds every file's families with the
  prelude callables, keeps a separate bundled type index for prelude types, and warns
  (`nv::semantic::shadows_prelude`) when a struct, function or operation takes a prelude name.
- **Where:** `sem/prelude.rs:18-98`; `sem/builtins.rs:36-60`, `:131-139`; `sem/resolve.rs:855-866`.
- **Status:** shipped.
- **Why magic:** a user cannot write a prelude for a package.
- **Moves via:** F1 and A12.
- **Verdict:** **partial.**

### O4. The hardcoded identities

This table lists every string the compiler uses to find a declaration in the bundle. It is the
single most direct measure of the work left.

In the table, `r/` means `sem/resolve/` and other paths are under `sem/`.

| String | Role | Where |
| --- | --- | --- |
| `nv`, `nv::prelude`, `prelude` | the package, its scope | `prelude.rs:23`, `module.rs:305-309` |
| `nv::<module>` (11 modules) | bundle identity | `nieve_core_lib/src/lib.rs:7-20` |
| `nv::outcome::Report` | opaque error wrapper | `r/patterns.rs:595`, `r/patterns/coverage.rs:205` |
| `Report`, `Result` | try, throw, defer | `resolve.rs:510`, `:1924`, `:1934`; `r/defer.rs:63` |
| `nv::iter::Iterator`, `Iterable` | `for` protocol | `r/iteration.rs:105-108` |
| `Next`, `next` | iterator effect, method | `r/iteration.rs:152-155` |
| `CollectionIterator`, `Option` | collection hook shapes | `core.rs:305-370` |
| `nv::collections::From{Elements,Entries}` | literals | `r/collections.rs:351`, `r/traits.rs:196` |
| `nv::op::equals` | constant patterns | `r/patterns.rs:402` |
| `equals`, `hash`, `less_than` | key bounds | `r/collections.rs:325-331` |
| `is`, `nv::control::is` | contract condition | `contracts.rs:377` |
| `NonSuspending`, `Infallible` | effect bounds | `r/traits.rs:57-59` |
| `Self`, `self` | receiver and type | `resolve.rs:647`, `:679`, `:756`; `r/traits.rs:333` |
| `default` | argument keyword | `syntax/ast/lower.rs:983` |
| `package.nv`, `workspace.nv`, `src`, `test` | file layout | `analysis/package.rs:13-38` |

- **Status:** shipped.
- **Why magic:** each row is a language role attached to a name that a user declaration could also
  take. Most rows compare `Name` text, not a resolved declaration, so shadowing can confuse them
  (for example, a user function `is` is matched by the contract decoder).
- **Moves via:** F4 (every row but the last two becomes a declared lang item, resolved once).
- **Verdict:** **partial.** The roles stay. The strings go.

### O5. Module and package identity

- **What:** a module's name is its relative file path with separators turned into `::`. `nv::...`
  paths always resolve to the bundle. Other paths resolve to files of the current package or of a
  dependency package. A file outside a package can reach only `nv` and host packages. Aliases
  (`as:`) rebind a module name per file. Inherent impls must live in the type's package.
- **Where:** `sem/module.rs:95-105`, `:284-380`, `:456-466`; `analysis/package.rs`;
  `analysis/db/graph.rs`.
- **Status:** shipped (`docs/modules.md`).
- **Why magic:** the module system is a compiler subsystem, not a library. Nothing here is
  special-cased by the names of user modules, but nothing is declarable either.
- **Moves via:** F1 (import and package attributes), F2 (`ModuleRef`), plus loaders and searchers
  (B13) for non-`.nv` modules.
- **Verdict:** **keep** the resolver. The attribute surface moves (A10 to A14).

### O6. Receivers and `self`

- **What:** `self` is a keyword in the grammar. Operation functions must have it as first
  parameter. `var self` marks a mutating method, and trait method signatures treat it as the
  receiver. A first parameter named `self` also makes a function callable with method syntax.
- **Where:** `grammar.js:93`, `:221-223`; `sem/resolve.rs:1696`; `sem/resolve/mutation.rs:44-48`,
  `:453`.
- **Status:** shipped.
- **Why magic:** it is syntax, with no `nv` name.
- **Moves via:** none.
- **Verdict:** **keep.**

### O7. Synthesized callables

- **What:** the compiler invents a callable that no source declares: every struct gets a
  memberwise initializer (a "builder") whose parameters are its fields, with their defaults.
  `Self { ... }` and `Self(...)` construct through the same field list.
- **Where:** `sem/records.rs:696-780` (`builder`, marked `intrinsic: None`);
  `sem/resolve.rs:4538-4594` and `:5190` (`Self` calls).
- **Status:** shipped.
- **Why magic:** the synthesized body-less functions have no declaration for hover, rename or
  completion to anchor on, other than the struct itself.
- **Moves via:** F7 (body-less impl means "synthesize", with the memberwise initializer as the
  first derive; `records::builder` is the precedent named in the derive discussion).
- **Verdict:** **partial.** The semantics stay. The mechanism becomes declared.

### O8. Naming rules enforced as errors

- **What:** `const` names must be `UPPER_SNAKE` (`nv::semantic::constant_name`, with a rename fix).
  Declaring a name the prelude exports warns. Binding `nv` as an alias is an error
  (`nv::semantic::reserved_name`). The package name `nv` is reserved
  (`nv::project::reserved_package_name`).
- **Where:** `sem/constant_name.rs:13-23`; `sem/resolve.rs:3161`; `sem/prelude.rs:19-23`,
  `:57-69`; `analysis/db/graph.rs:16`, `:168`.
- **Status:** shipped.
- **Why magic:** these are lints with a fixed identity and no way to configure or declare them.
- **Moves via:** F1 (declared lints, once `lint::` exists, B11).
- **Verdict:** **move** the style rule. **keep** the reserved root.

## 6. Control flow and lowering

The control-flow stack in `control-flow/00` to `14` is on `main`. These constructs are language
syntax, so their existence is not magic. The items below list what each one hardwires.

### C1. `if`, `while` and binding conditions

- **What:** conditions are `Bool` or a `let` pattern. A pattern condition binds in the branch.
  `is<T>` and contract implications narrow places in the branch (P9). Assignments and escaping
  lambdas discard narrowing.
- **Where:** `sem/resolve/narrowing.rs:308-415` (`resolve_conditional`);
  `sem/resolve/control_flow.rs:78-132` (`resolve_while`); `grammar.js:359-362`, `:370-374`,
  `:388-390`.
- **Status:** shipped.
- **Why magic:** the `Bool` identity (P2) and the narrowing hooks (P9).
- **Moves via:** F4, F8.
- **Verdict:** **keep.**

### C2. `match`

- **What:** pattern checking, guards, binding scopes and an exhaustiveness check over
  constructors. Constructors are enum variants, structs, `Bool`, `Unit`, integers and `Entry`.
  `Report` is rejected as opaque.
- **Where:** `sem/resolve/patterns.rs:41-160`, `:447-732`; `sem/resolve/patterns/coverage.rs`.
- **Status:** shipped (control-flow 03 to 05).
- **Why magic:** the constructor set is closed over compiler primitives (P2, P5, P7).
- **Moves via:** F4, F5.
- **Verdict:** **keep** the algorithm. The type special cases move.

### C3. `for`

- **What:** `for p in x` looks for `nv::iter::Iterator` or `Iterable` conformance, calls `next` and
  `iterator` by name, reads the `Next` associated effect for the loop's effects, and binds the item
  type from the trait argument.
- **Where:** `sem/resolve/iteration.rs:25-190`; `grammar.js:364-368`.
- **Status:** shipped (control-flow 08).
- **Why magic:** names in P11.
- **Moves via:** F4.
- **Verdict:** **partial.**

### C4. `defer`

- **What:** a block that runs at scope exit, last-declared first, cannot jump out, and may bind an
  `exit` value of type `Result<Unit, E>` whose `E` is the union of what the scope may throw.
- **Where:** `sem/resolve/defer.rs:13-110`; `sem/resolve/control_flow.rs:241-248`;
  `grammar.js:376-381`.
- **Status:** shipped (control-flow 07).
- **Why magic:** a language construct. It names `Result` (P11).
- **Moves via:** F4.
- **Verdict:** **keep.**

### C5. Jumps, lambdas and in-place calls

- **What:** `return` leaves the nearest function, and is allowed inside a lambda only when the
  lambda is a `calls_in_place` argument. `give` leaves the nearest lambda. `break` and `continue`
  take labels. Lambda frames collect the `give` types and join them.
- **Where:** `sem/resolve/control_flow.rs:133-319`; `sem/contracts/proof.rs`; `grammar.js:383-386`.
- **Status:** shipped (control-flow 06, 12, 13).
- **Why magic:** in-place calls come from the contract in A7, which has no general form.
- **Moves via:** F1, F2 for the contract.
- **Verdict:** **keep.**

### C6. Pipelines, composition, holes and implicit parameters

- **What:** `x |> f(a)` inserts `x` as the first argument. `f >> g` builds a composed function.
  `$` makes a partial application. `$$` names the pipeline topic. `$0`, `$1` name implicit lambda
  parameters. Trailing lambdas attach to calls.
- **Where:** `sem/resolve.rs:2526-2597` (`$` forms), `:3518-3564` (stages), `:3564-3624`
  (composition), `:5482` (inserted topic argument); `grammar.js:341-351`, `:441-458`.
- **Status:** shipped (control-flow 01, 02).
- **Why magic:** fixed syntax rewrites with no `nv` names.
- **Moves via:** none.
- **Verdict:** **keep.**

### C7. Mutation and places

- **What:** `var self` methods, `var` parameters passed with `&`, exclusivity (one writable place
  per call), `var` capture rules, and writes that discard narrowing. The `var` mode is part of the
  function type.
- **Where:** `sem/resolve/mutation.rs`; `sem/resolve/narrowing.rs:172-181`; `grammar.js:454`.
- **Status:** shipped (control-flow 09).
- **Why magic:** none by name. It is the value-semantics core.
- **Moves via:** none.
- **Verdict:** **keep.**

### C8. Effects: `throws`, `effects`, `suspend`, bounds

- **What:** a function has an effect set made of its thrown types and a `suspend` flag. The clause
  is `throws E`, `effects suspend throws E`, or a projection of a trait's associated effect. Callers
  must handle or propagate. Trait effects are upper bounds. An implementation may do less. Inferred
  `throws` can be written out by a code action. Two marker bounds, `NonSuspending` and `Infallible`,
  are matched by name inside `when` constraints on an associated effect.
- **Where:** `grammar.js:97-110`; `sem/effects.rs`; `sem/types.rs:588-595`;
  `sem/resolve/traits.rs:22-26`, `:56-70`, `:976-984`, `:1107-1112`; `sem/throws_fix.rs`.
- **Status:** shipped (control-flow 10, 14; `docs/effects.md`). `docs/effects.md` also plans
  `satisfy`, `errors_of`, `requires` and `provide` (B12).
- **Why magic:** two bound names, plus an effect algebra with no declared vocabulary.
- **Moves via:** F4 for the two bound names (declared marker effect bounds).
- **Verdict:** **keep** the algebra. **move** the two names.

### C9. `Self`, initializers and variant shorthand

- **What:** `Self` names the receiver type in impls, traits and initializers. `.Case` and
  `.Case(...)` pick a variant of the expected enum, and fail without an expected enum type.
  `init` declarations replace the memberwise initializer.
- **Where:** `sem/resolve.rs:647`, `:679`, `:756`, `:4158-4235`; `sem/resolve/traits.rs:333`,
  `:455`, `:786`; `grammar.js:203-208`, `:334-339`, `:357`.
- **Status:** shipped.
- **Why magic:** language syntax. The synthesized builder is O7.
- **Moves via:** none.
- **Verdict:** **keep.**

### C10. Declaration-level rules that look like lints

- **What:** duplicate declarations, unknown operations, receiver rules for operation overloads
  (`nv::semantic::operation_name`, `operation_receiver`), collection impl shape checks, and
  `constant_name` (O8). Each has a fixed code and message.
- **Where:** `sem/operations.rs:187-269`; `sem/resolve/collections.rs:26-122`;
  `sem/constant_name.rs`.
- **Status:** shipped.
- **Why magic:** they are rules of the language, so some belong to the compiler, but no code is
  declared anywhere a user, a doc page or a suppression attribute can name it.
- **Moves via:** F1 (declared diagnostics, B11), F8.
- **Verdict:** **partial.**

## 7. Tooling and language server

The language server and editor integrations read the same facts as the compiler, but also keep
tables of their own. Each table is a second copy of something a declaration could say.

### T1. Attribute-name completion

- **What:** typing `#[` offers `meta::doc`, `nv::meta::doc`, the two contracts (on callables and
  function types), and on bundled files `compiler::primitive`, `compiler::display` and
  `compiler::intrinsic`, filtered by node kind. The inserted snippets are hardcoded per name:
  `meta::doc(#:md("Description"))`, `contract::calls_in_place(action, count: .ExactlyOnce)`,
  `contract::implies(when: returned(true), condition: is<Type>(value))`, otherwise `("name")`.
- **Where:** `syntax/attribute.rs:76-142`; `analysis/syntax.rs:178`.
- **Status:** shipped. `collection::default_storage` is never offered.
- **Why magic:** completion knows attribute names and their argument shapes from source text, not
  from a declaration. A new attribute would have no completion.
- **Moves via:** F1 and F8: completion lists declared attributes valid for the target and builds
  snippets from the parameter list. F2 gives argument-position completion (parameter names,
  type names, module members).
- **Verdict:** **move.** This is the most user-visible gap.

### T2. Inner-directive completion

- **What:** typing `#![` offers `scope::import(` (found by scanning the line text, because the
  parse is unreliable mid-edit) and the two `project::` forms. Inside `scope::import(`, completion
  lists modules from package layout (by walking directories) and public members of the chosen
  module, using the text before the cursor.
- **Where:** `analysis/syntax/import_completion.rs:11-300` (`DIRECTIVE`, scanning at `:51-60`);
  `syntax/project.rs:30-48`; `syntax/lib.rs:75`.
- **Status:** shipped.
- **Why magic:** import completion is a dedicated string scanner. `scope::operations`,
  `scope::export` and `types:` selectors get less support.
- **Moves via:** F1, F2 (`ModuleRef`, `List<MemberRef>`): the same declaration drives completion
  for every importer.
- **Verdict:** **move.**

### T3. Hover topics for keywords and attributes

- **What:** hovering a keyword shows a documentation topic chosen by a table:
  `function`, `return` to `nv::syntax::function`, and so on. Hovering `meta::doc` shows its topic.
  Hovering a contract attribute shows the function topic. Hovering any other attribute, including
  `compiler::*` and `collection::default_storage`, shows nothing. Hovering a project directive uses
  a separate table.
- **Where:** `syntax/lib.rs:107-136`; `syntax/attribute.rs:24-51`; `syntax/project.rs:6-28`;
  `crates/nieve_docs`.
- **Status:** shipped.
- **Why magic:** a keyword-to-topic table in Rust, with no link from a declaration to its topic.
- **Moves via:** F8 (hover reads `meta::doc` on the attribute's declaration). Keyword hover stays
  a table, because keywords are syntax.
- **Verdict:** **partial.**

### T4. Contract text in signatures

- **What:** a callable with contracts shows them in hover and signature help, rendered back to
  source text by a function that writes `#[contract::calls_in_place(...)]` and
  `#[contract::implies(...)]`.
- **Where:** `sem/contracts.rs:162-190`; `sem/resolve.rs:1804-1808`.
- **Status:** shipped.
- **Why magic:** a printer for two attributes, with hardcoded syntax.
- **Moves via:** F8 (print stored attribute values with a generic formatter).
- **Verdict:** **move.**

### T5. Hand-written diagnostics for broken directives

- **What:** three recovery functions give specific messages for unfinished `#[`, `#![scope::import(`
  and `#![project::...` text, by inspecting the shape of the tree-sitter error node.
- **Where:** `syntax/attribute.rs:173-250`; `syntax/project.rs:76-145`; `syntax/recovery.rs:6-41`.
- **Status:** shipped.
- **Why magic:** error messages are keyed to the three grammar shapes of G1, G2, G5 and the text of
  `meta::doc` ("such as `#:md(\"Description\")` for `meta::doc`").
- **Moves via:** F1 (one general `#[path(args)]` recovery over declared parameters).
- **Verdict:** **move.**

### T6. Highlight queries

- **What:** the highlight query lists the directive words by spelling: `scope`, `import`,
  `members`, `types`, `operation`, `operations`, `export`, `as` and `literal_defaults` are keywords,
  `project`, `package` and `dependency` are attributes, and an argument value spelled `default` is a
  keyword. Annotation names in `#[...]` are already highlighted generally. The editor query, the
  language server (`syntax/highlight.rs:21-49`) and the site share the file.
- **Where:** `editors/nvim/queries/nieve/highlights.scm:16`, `:37`, `:48-50`, `:54-55`.
- **Status:** shipped.
- **Why magic:** a directive's argument words are highlighted by listing them, and a new attribute's
  argument labels would not be.
- **Moves via:** F1 (highlight labels and paths from the general annotation node) and F9.
- **Verdict:** **move.**

### T7. Top-level item lists in three places

- **What:** the set of top-level node kinds is written in the grammar (`grammar.js:13-18`), in the
  site's highlighter (`site/src/lib/nieve-highlight.ts:19-35`) and in the markdown renderer
  (`crates/nieve_markdown/src/code.rs:106-121`). The renderer's copy has already drifted: it omits
  `trait_declaration` and `trait_impl`.
- **Where:** as listed.
- **Status:** shipped, with a live defect: a code fence made only of a trait is treated as an
  expression and wrapped in `function example() -> Int {` (`code.rs:83-89`).
- **Why magic:** three hand-kept lists of the same grammar fact.
- **Moves via:** F9 (generate the list from the grammar's node types).
- **Verdict:** **move.**

### T8. Built-in type hover re-parses the bundle

- **What:** hovering a type name whose symbol is a builtin type, or is unresolved, calls
  `CoreTypes::bundled()`,
  which parses all eleven bundled modules again, then looks the name up in the bundle's type index.
- **Where:** `analysis/syntax.rs:34-70`; `sem/builtins.rs:121-124`; `lsp/server.rs:284-300`.
- **Status:** shipped.
- **Why magic:** a special path for "bundled types", where a generic hover over a declaration would
  serve.
- **Moves via:** F8, F4.
- **Verdict:** **move.**

### T9. Code actions that write directive text

- **What:** the import quick fix builds `#![scope::import(module, members: [name])]` as a string and
  inserts it at a computed offset. The `throws` fix finds the clause by scanning backwards over
  source text for the literal word `throws`.
- **Where:** `sem/import_fix.rs:14-117`; `sem/throws_fix.rs:59-100`.
- **Status:** shipped.
- **Why magic:** edits are produced by string formatting, not by editing a typed attribute value.
- **Moves via:** F1, F2 (attribute values as typed trees, printed by one formatter).
- **Verdict:** **partial.** Text edits stay. The templates come from the declaration.

### T10. Diagnostic codes are compiler-owned strings

- **What:** 134 distinct `nv::<area>::<name>` code strings are written as literals in Rust across
  syntax, semantic, contract and project. `nv/lang.nv:2` lists a `diagnostic` namespace that does
  not exist. Messages are formatted in place.
- **Where:** for example `sem/core.rs:132`, `sem/contracts.rs:258`, `analysis/db/graph.rs:16-21`,
  `syntax/recovery.rs:34`.
- **Status:** shipped. The LSP and docs cannot list, document or configure a code, because no
  declaration exists for it.
- **Why magic:** a lint or diagnostic is an entity (a `DiagnosticRef` or `LintRef`) with a code, a
  default level and a description. Here it is a string.
- **Moves via:** F1, F2 (`LintRef`, `DiagnosticRef`), F8.
- **Verdict:** **partial.** The compiler keeps its own diagnostics, but they should be declared in
  `nv::lang` so that `lint::allow(...)` and docs can refer to them.

## 8. Planned batches

These items are not on `main`. For each, the question is how much compiler recognition the plan
adds, and whether it can be avoided. The sources are `docs/attributes.md`, `docs/comptime.md`,
`docs/typed_literals.md`, `docs/code_objects.md`, `docs/modules.md`, `docs/effects.md`,
`docs/context.md`, `docs/numeric_types.md`, `docs/tooling.md`, and the attributes, strings and
derive discussion that opens the next batch.

### B1. `attribute` declarations and their bootstrap

- **What:** a callable kind `attribute` with a signature, overloads, a body that returns an effect
  value, and meta-attributes (`meta::targets`, `meta::repeatable`, `meta::retention`). Core
  attributes are declared in `nv::lang` with intrinsic bodies. Arguments are compile-time constants.
- **Where:** `docs/attributes.md:69-89`, `:100-102`; `nv/lang.nv:1-5` (placeholder).
- **Status:** planned (the attributes batch). The docs say "compiler-known bootstrap facilities
  establish the primitive contract without circular self-definition".
- **Why magic:** `meta::targets` is an attribute of the `attribute` declaration itself, so something
  must be recognized by name before any declaration can be read.
- **Moves via:** F1.
- **Verdict:** **keep** the bootstrap, as small as possible (S3).

### B2. The compile-time evaluator and the callable kinds

- **What:** `literal`, `loader`, `searcher` and `macro` are specialized callable kinds with the same
  signature grammar as functions. They run in a compile-time context with a restricted effect
  contract. The evaluator also runs attribute bodies.
- **Where:** `docs/comptime.md:48-65`; `docs/typed_literals.md:75-135`;
  `docs/code_objects.md:39-70`.
- **Status:** planned. No evaluator exists on `main`.
- **Why magic:** the evaluator is the engine every move in this document depends on.
- **Moves via:** F1, F3.
- **Verdict:** **keep.** It is the largest single piece of compiler work, and not recognition by
  name.

### B3. Source-aware literal parameter types

- **What:** `TextLiteral`, `IntegerLiteral` and `FloatLiteral` give a literal interpreter the
  original text with spans, or the exact numeric lexeme before any default-width conversion.
  `ListLiteral` and `MapLiteral` are candidates.
- **Where:** `docs/typed_literals.md:137-165`.
- **Status:** planned.
- **Why magic:** they are types whose values the compiler constructs from source text, which a
  library cannot do.
- **Moves via:** F3.
- **Verdict:** **keep** as declared lang items with opaque representation.

### B4. Typed entity references: `ParamRef`, `TypeRef`, `ModuleRef`, `MemberRef`, `LintRef`

- **What:** attribute and literal parameters whose argument is a name that denotes a program entity.
  `docs/attributes.md:72-77` writes `allow(_ diagnostic: DiagnosticRef, reason: Markdown? = null)`.
  `docs/code_objects.md:7-17` has `Symbol` and `CodeObject` for module references. The conversation
  adds `ParamRef` for `calls_in_place`, `LintRef` for `lint::allow` and typed member lists for
  `scope::import(..., types: [...])`.
- **Where:** `docs/attributes.md:72-77`; `docs/code_objects.md:5-37`. No type of this kind exists in
  `nv` today.
- **Status:** planned and not designed.
- **Why magic:** the argument is written as a bare name, so its type decides how it is resolved.
  That is a rule of the call site, not a value, so the compiler owns the "resolve this name as an
  entity of kind X" step even if the types are declared in `nv`.
- **Moves via:** F2. One general rule: a parameter of an entity-reference type resolves its argument
  as a name in the scope the type specifies (callee parameters, module members, types).
- **Verdict:** **partial.** Declared types, compiler-owned resolution rule. This is the open
  question.

### B5. Derive: an empty `impl` that synthesizes members

- **What:** `impl Equatable for Point {}` is a request. A `#[derive::template]` impl of the trait
  runs at compile time over `reflect::fields<T>()` and fills the members. It is a compile-time loop,
  not a token macro.
- **Where:** the derive discussion; precedent in `sem/records.rs:696-780` (memberwise initializer)
  and a `records::builder` helper.
- **Status:** planned.
- **Why magic:** "an empty impl means synthesize" is a rule the compiler must know once. Without it
  there is nothing to attach the template to.
- **Moves via:** F7, F3, F8.
- **Verdict:** **partial.** The rule stays. Every individual derive is library code.

### B6. Reflection and retention

- **What:** `reflect::fields<T>()`, `reflect::attributes<T>(of:)` and `items_with<T>()` return
  ordinary values (structs and enums declared in `nv`) describing declarations and attribute
  instances. Retention has two levels: `.Compile` (default) and `.Runtime`.
- **Where:** `docs/attributes.md:132-148`, `:168-171`.
- **Status:** planned.
- **Why magic:** the entry points are intrinsics. The value types are ordinary. A stored attribute
  instance is the shared source for compiler, lints, docs and the language server.
- **Moves via:** F8.
- **Verdict:** **partial.** Intrinsic entry points stay. Everything reflected is data.

### B7. String interpolation lowering

- **What:** `"\(expr, label: x)"` lowers to a call on an `interpolate` operation over a builder.
  The grammar must accept the escape form and nested expressions.
- **Where:** the strings discussion; no code yet (G11 shows the current lexer).
- **Status:** planned.
- **Why magic:** a syntax rewrite to a named operation, like pipelines (C6).
- **Moves via:** F3 (the builder type declares how it receives segments).
- **Verdict:** **keep** the lowering. The operation and builder are declared.

### B8. The string family and type-prefixed literals

- **What:** `Markdown` and `StringBuilder` become real types in `nv::text`. `Sql "..."` works like
  `Set [..]`: a type name before a literal selects the interpreter. `#:md` becomes a declared
  `literal`.
- **Where:** `docs/typed_literals.md:75-135`; A3, G6.
- **Status:** planned.
- **Why magic:** none beyond B2 and B3, if the type-prefix form is general.
- **Moves via:** F3.
- **Verdict:** **move.**

### B9. `Equatable` and `Hashable` traits

- **What:** a type implements each trait once, which collections require for keys. `equals` stays
  the operation you call. This replaces the `hash` operation in `nv/op.nv:25-26`.
- **Where:** `nv/op.nv:16-26`; P12; `nv/collections.nv:296-340`.
- **Status:** planned. Today bounds are operation names checked by hand (P12).
- **Why magic:** once they are traits, the key-bound check is an ordinary bound, and derive (B5) can
  target them.
- **Moves via:** F5.
- **Verdict:** **move.**

### B10. The `lint`, `diagnostic`, `tooling`, `reflect` and `capability` namespaces

- **What:** declared diagnostics and lints (`allow`, `warn`, `deny`), embedded language services
  (`tooling::embedded`), reflection policy and capability requirements.
- **Where:** `nv/lang.nv:1-2`; `docs/attributes.md:91-98`, `:197-200`; `docs/tooling.md:119-140`.
- **Status:** planned. `lint::allow` appears in `docs/attributes.md:29` but nothing implements it.
- **Why magic:** each needs a stable identity for the entities it names (lints, diagnostics,
  services). Today those identities are strings (T10).
- **Moves via:** F1, F2, F8.
- **Verdict:** **move.**

### B11. Compiler-recognized callables named in the docs

- **What:** `widen<Target>(value)` (an accepted intrinsic), `convert<T>`, `narrow<T>`, `provide`
  (`context.md:45`), `satisfy` and `errors_of` (`effects.md:48`), `requires` as an effect,
  `get_optional`, `Exit` and `Cause`. Several are described as "recognized by resolved identity".
- **Where:** `docs/numeric_types.md:87-116`; `docs/context.md:44-78`; `docs/effects.md:44-90`;
  `docs/errors.md:601-610`.
- **Status:** planned, to varying degrees.
- **Why magic:** each would be a new entry in the hardcoded table of O4.
- **Moves via:** F4 (declared lang items), F6.
- **Verdict:** **partial.** Most are lang items. `widen` and `provide` need compiler support.

### B12. Loaders, searchers, CodeObject imports and package extensions

- **What:** imports whose module is produced by a loader (`json(path("config.json"))`), `Symbol` and
  `CodeObject` values, a `literals:` import selector, packages exporting literal families, and
  `tooling::embedded` services. A `Resource` pipeline connects searchers, loaders and imports.
- **Where:** `docs/code_objects.md:39-77`; `docs/modules.md:127-135`;
  `docs/typed_literals.md:229-242`; `docs/tooling.md:280-307`.
- **Status:** planned and exploratory.
- **Why magic:** imports become calls to loaders, so the import attribute must accept both module
  paths and loader calls. The resolver must run the evaluator during resolution.
- **Moves via:** F1, F2, F3.
- **Verdict:** **partial.** The resolver stays. Loaders are library code.

### B13. The `#=` and `#!` prefixes

- **What:** `#=function(...)`, `#=(...)`, `#={...}` request compile-time evaluation, and
  `#!macro(...)` expands a macro. `#![` and `#!Identifier` are told apart by the next token.
- **Where:** `docs/comptime.md:3-30`.
- **Status:** planned. The macro semantics are provisional.
- **Why magic:** prefixes are grammar, as `#:` is today. They add three grammar rules and no names.
- **Moves via:** none.
- **Verdict:** **keep.** Syntax.

## 9. The minimal compiler-known substrate

Some things cannot be written in Nieve, because they are what Nieve is written on. The list below
is what must stay in the compiler after every `move` verdict in this document has been carried out.
It is deliberately small, and each entry says why.

- **S1. Primitive representations.** `Int8` to `Int128`, `UInt8` to `UInt128`, `Float32`,
  `Float64`, `Never`, `Unit`, `Any`, `String`, and one sequence container (`Vec`) that the literal
  construction traits take as input. A library cannot define the machine representation of an
  integer, the type of a diverging expression, or the argument of `FromElements`. `Bool` may
  become an ordinary two-variant enum with lang-item variants. The other eight collection storages,
  `Entry`, `Text` and `Path` leave the enum.
- **S2. Lang items: declared roles, not strings.** A declaration marked with a role, resolved
  once at load, replaces every row of the table in O4. The roles the compiler needs are: the four
  literal defaults and the string, boolean and unit literal types, the prelude module, `Result` and
  `Report` (for `try`, `throw` and `defer`), `Iterator`, `Iterable` and the `Next` effect (for
  `for`), `FromElements` and `FromEntries` (for bracket literals), the equality operation or trait
  (for constant patterns), and the two effect bounds `NonSuspending` and `Infallible`. A role is a
  thin declared attribute, in the style of a lang item in other languages, so the compiler never
  compares a name.
- **S3. The attribute bootstrap.** The `attribute` declaration form, a compile-time evaluator that
  can run an attribute body and read its constant arguments, and one rule for entity-reference
  parameters ("resolve this name as a parameter, type, module or member, according to the
  parameter's type"). `meta::targets` has to be understood before any other attribute declaration is
  read. Reading `package.nv` before analysis (name, dependencies, `Version`) is part of the same
  bootstrap, because the evaluator needs a package graph first. The rest of the attribute catalog is
  `nv` source.
- **S4. The analyses.** Overload resolution and coherence, type inference, narrowing,
  exhaustiveness, effect inference and checking, mutation exclusivity, contract proof,
  definite-return and reachability. They are algorithms, not names. They may read declared
  attributes and lang items, and they are free to emit diagnostics.
- **S5. The syntax.** One annotation grammar (`#[path(args)]`, `#![path(args)]`), the literal
  prefixes (`#:`, and later `#=` and `#!`), bracket and string literal forms with the hook for
  interpolation, keywords, operators and holes (G12 to G14), and the lowerings in C6. None of it
  names a library entity.
- **S6. The trust boundary.** Which packages may declare lang items, intrinsics and host functions.
  It should be a package permission, not the string `nv`.

Stated plainly, five things stay: the primitives (S1), the lang-item mechanism (S2), the attribute
evaluator and entity-reference resolution (S3), the analyses (S4) and the grammar (S5), plus the
trust rule (S6). Every attribute namespace, every attribute argument shape, every completion
snippet, every hover table, every hook signature and every diagnostic declaration is on the
`move` side. This is the claim that the rest of the design has to prove.

Two cautions for the design work that follows. First, S3 is where the user's goal and the risk meet:
the more of `scope::import` that is declared in `nv`, the more S3 has to express (module paths,
member lists whose element type depends on an earlier argument). If S3 cannot express it, the
import attribute is the one thing that stays hardwired. Second, the intrinsics in A6 and
P6 should be moved before attributes, because they are the lang-item mechanism (S2) in its
simplest form and prove it without the evaluator.

## 10. New language features, ordered by how much magic each removes

The count is the number of items in this document that cite the feature as the way out. Items
usually cite more than one, so the counts overlap. A feature that is cited by a `partial` item
removes only part of it.

| Rank | Feature | Items citing it |
| --- | --- | --- |
| 1 | F1 Declared attributes over one annotation grammar | 32 |
| 2 | F4 Thin intrinsics and declared lang items | 26 |
| 3 | F2 Typed entity references | 18 |
| 3 | F3 Compile-time evaluation and `literal` callables | 18 |
| 5 | F8 Stored attribute values and reflection | 14 |
| 6 | F5 Generic structs and key-bound traits | 7 |
| 7 | F6 Effect-polymorphic callbacks | 5 |
| 8 | F7 One `impl` form and "synthesize" | 4 |
| 9 | F9 Generated tooling tables | 2 |

- **F1.** It removes the grammar rules (G1 to G5, G8), the attribute catalog (A1, A2, A3, A7 to
  A12, A14) and most of the tooling copies (T1, T2, T5, T6, T9, T10). It depends on F2 for any
  attribute whose argument names an entity and on F3 for typed literal arguments, so the first
  version of F1 can only declare attributes with plain-value parameters (strings, booleans, enum
  cases).
- **F4.** It is independent of the evaluator, so it can ship first. It replaces the Primitive
  string tables and the whole of O4 with declared lang items (A4 to A6, A13, A15, P1, P2, P4,
  P6, P7, P11, P13, L3 to L6, O1, O2, O4, C1 to C4, C8). It is the only feature that needs no new
  expressive power in the language, only a new attribute-like marker.
- **F2.** It decides whether `ParamRef`, `LintRef`, module paths and `scope::import` member lists
  can be typed in `nv`. It is needed by A7 to A11, B4 and B10, and by every completion and rename
  that should come from a parameter type (T1, T2, T9, T10).
- **F3.** It moves the typed-literal family (G6, G7, G11, L1, L2, B3, B7, B8) and the typed
  manifest fields (A14). It depends on the evaluator (B2).
- **F8.** It moves hover, docs and diagnostics from hardcoded tables to stored attribute values
  (A3, A7, A10, P9, T1, T3, T4, T8, T10, B6).
- **F5.** It turns collection storage and `Entry` into library code and makes key bounds
  ordinary (P4, P5, P12, L4, O2, C2, B9).
- **F6.** It removes the four intrinsic identities that carry effects (`try`, `try_report`,
  `map`, `or_throw`), needing effect parameters and the operators `errors_of` and
  `without_errors` (P6, P8, P10, A6, B11).
- **F7.** It removes the capitalization rule and `collection_impl`, and gives derive and the
  memberwise initializer a common mechanism (G9, L5, O7, B5).
- **F9.** It removes drift between the grammar and its three copies (T6, T7).

A build order that follows dependencies and not counts would be: F4 and F9 (no new expressive power
needed), then F1 with plain-value parameters, then F2, then F3 with the evaluator, then F8, F5, F6
and F7. Eleven of the 66 items marked `move` or `partial` need only F4 or F9 (A4, A5, A15, P7, P11,
P13, L6, O1, O4, C3, T7), and can land before attributes are declarable.
