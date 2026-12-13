# Nieve architecture review (read-only)

Repo: `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve`, main at `b4c57e8`, clean. `cargo test --workspace` passes (all suites green). Nothing in the repo was modified.
README and `docs/` are treated as sketches, not spec. Everything below about "implemented" is from reading the Rust code.

## 1. Architecture map

### Crates
| Crate / dir | Role | Size |
|---|---|---|
| `src/` (root `nieve` bin) | CLI via `usage-rs` derives: `check`, `tree`, `ast`, `docs`, `lsp` (one-shot probes plus server), `completion`. `src/report/*` renders miette text/JSON | ~1.5k LOC |
| `crates/tree-sitter-nieve` | Grammar (`grammar.js`, 210 lines) plus checked-in generated parser. Also used by Neovim for highlighting | small |
| `crates/nieve_frontend` | The language: syntax wrapper, AST lowering, semantic analysis, package and module discovery, embedded docs, bundled core `.nv` | ~9k LOC |
| `crates/nieve_lsp` | `lsp-server` + `lsp-types`, stdio server and `probe.rs`. Request handlers in `server/*.rs` | ~2.5k LOC |
| `crates/nieve_markdown` | Shared Markdown to text/spans renderer (`nieve docs`, nvim docs window) | small |
| `editors/nvim`, `site/` | Lua plugin (setup, docs, inlay toggle, quickfix preview) and a Fumadocs site | |

Workspace-wide `unsafe_code = "forbid"`. The dependency direction is clean: `nieve_lsp -> nieve_frontend`, and the root binary depends on all three. The CLI and LSP both call the same `nieve_frontend` API.

### Pipeline (implemented)
1. **Parse.** `syntax::parse(&str) -> ParsedSource { tree: tree_sitter::Tree }` (`syntax.rs:431`). It always does a full parse (`parser.parse(source, None)`). There is no hand-written lexer, no CST of your own, and no use of tree-sitter's incremental edit API.
2. **Syntax diagnostics.** `syntax/recovery.rs` walks ERROR/MISSING nodes and adds targeted messages (attribute, import and project-directive parts). Codes follow `nv::syntax::*`.
3. **Lowering to AST.** `syntax/ast/lower.rs` builds `ast::SourceFile<'a>`, which borrows `&'a str` from the source. It has `Function`, `Struct`, `Binding`, `Expr` (Name, Pipeline, literals, Collection, Block, Call, Field, Construct, If), `TypeName`, `Annotation`, `Operation`, `OperationImpl`, `CollectionImpl`, `TypeDeclaration` and `ModuleImport`. Nodes carry byte spans but have no node IDs.
4. **Semantic analysis.** `semantic::analyze_files` / `analyze_package` (`semantic/module.rs`) return `ModuleAnalysis { models: Vec<SemanticModel>, layout, .. }`. `resolve.rs` is 2.9k lines and holds name resolution, overload selection, call checking, block/binding typing and field/construct checking.
   - `inference.rs`: generic argument matching (`match_call`, `Mismatch`).
   - `effects.rs`: `throws` fixpoint propagation.
   - `operations.rs`: user-extensible operators.
   - `records.rs`: struct construction.
   - `imports.rs`, `import_fix.rs`, `constant_name.rs`, `literals.rs`, `builtins.rs`.
5. **Core library in `.nv`.** `crates/nieve_frontend/nv/src/{op,numeric,types,control,prelude}.nv` are `include_str!`'d and parsed once into `OnceLock<Vec<ParsedSource>>` and `OnceLock<Vec<SourceFile<'static>>>` (`semantic/core.rs`). They are appended to every analysis as extra files, and LSP go-to-definition into them works via `bundled_source`.
   - Primitive types come from attributes like `#[compiler::primitive]`.
   - Intrinsics come from `#[compiler::intrinsic("control.throw")]`.
   - `throw<E>(_ error: E) -> Never throws E` is written in Nieve itself. This is a good pattern.
6. **Packages and modules.** `package.rs` handles `package.nv` and `workspace.nv` discovery. `#![project::package(..)]` and `#![project::dependency(.., source: workspace())]` are parsed from the tree. Imports are `#![scope::import(mod::path, members: [..])]`, `types: [..]` or `as:`. `scope::export`, `scope::operations` and `scope::literal_defaults` also exist.
7. **Tooling queries** on `ParsedSource`, each taking source text and offset: highlights, folding, selection, completions (attribute, import, field-construction, symbol), signature help, parameter type hints (inlay), and `semantic()`.
8. **LSP** (`nieve_lsp/src/server*.rs`, `documents.rs`). Capabilities: hover, definition, declaration, references, rename + prepare, document highlight, document symbols, folding, selection range, inlay hints, signature help, completion, quick fix code actions, diagnostics. Sync is FULL text, and positions are converted from UTF-16 at the protocol boundary.

### Key data structures
- `ast::*` (above).
- `semantic::types::Type<'a>` is `Builtin(&str) | Hole | Applied(&str, Arc<[Type]>) | Struct{index,name} | Parameter{function,index,name}`.
- `model::SemanticModel<'a>` holds `declarations`, `references`, `locals`, `calls: Vec<ResolvedCall>`, `effects: Vec<Effect>`, `inferred_throws` and `diagnostics`. `DeclarationId` is an enum of Function, Operation, Parameter, Label, TypeParameter, Struct, BuiltinType, Field, Constant and Local (indices into per-analysis vectors).
- `model::FunctionInfo` holds type parameters, parameters (label/binding/type/default), return type and `error_type: Option<Type>`.
- `Diagnostic { code: &'static str, message, span }`.

### Implemented vs documented-only
| Area | State |
|---|---|
| Functions, labeled params, defaults, overloads, generics (explicit and inferred type args), structs (fields, initializers, delegation, mutability), `let/var/const`, `if`, pipeline, collections, numeric literals, user operations, module/package/workspace layout, `throws` | implemented |
| `throws E` on a function plus `throw` intrinsic, with inferred union shown as `throws A \| B` in hover/signature | implemented, narrow (see 3.1) |
| `requires` / capabilities / `Context<R>` / `provide` | docs only (`requirements.md`, `context.md`, `capabilities.md`). Zero code references |
| `suspend` inference, scopes, `launch`/`async`, cancellation | docs only (`effects.md`, `resources.md`). Zero code references |
| Effect-polymorphic generics (`effect E`), `satisfy`/`errors_of` | docs only |
| Function types, closures/lambdas, `match`, enums/sum types, traits/interfaces, loops, `return`, `try` | **not in grammar** and not in code (`grep` on `grammar.js` finds none). `docs/errors.md` assumes `try`/Result-like surface |
| Comptime, macros, typed literal interpreters (`#:`), CodeObjects | mostly docs. Only `#:md(...)` exists |
| Host descriptors, embedding API | docs (`embedding.md`) only. AGENTS says "Keep host API descriptors available to analysis" but no code exists |
| FuseVM backend / IR | none. Docs say "Nieve IR -> FuseVM instructions", but there is no IR crate |
| Formatter, linter | none |

## 2. Strengths worth keeping
- **One frontend, three consumers.** CLI, LSP and (intended) embedders share `nieve_frontend`. The rule "LSP owns only protocol and position conversion" is followed. Probes (`nieve lsp ...`) make the editor features testable from the CLI.
- **Core library written in Nieve** with `compiler::primitive` and `compiler::intrinsic` attributes. Operators and numeric defaults live in `.nv` and are user-extensible (`operation`, `impl ... for`, `scope::operations`). This is the right shape for "features in the language, not library land", and for later binding host functions to intrinsics.
- **Signatures show inferred effects.** Hover and signature help already print `throws A | B` for inferred functions. Inlay hints show the inferred throws offset. This is the feel of effects-in-signatures even though the checker is small.
- **Error-tolerant editing was designed in.** The grammar keeps incomplete attributes and imports attached to the next declaration, and completion works with a missing `}` (test `completes_locals_when_the_closing_brace_is_missing`). That is the hard part of editor feel, and it is already working.
- **Strict module and file model** (file = module, directories group, explicit imports, `package.nv` / `workspace.nv`). It maps well to a hermetic, host-loaded module system.
- **Diagnostic codes** (`nv::domain::name`), a diagnostics struct that is free of LSP types, and tests plus an examples corpus (`examples/{syntax,semantics}/{valid,invalid}`).
- **Docs are honest** about open decisions ("provisional", "open decisions" sections), which makes it easy to separate sketch from fact.

## 3. Per-priority assessment

### 3.1 Strong static typing and inference

**Current algorithm.** There is no unification and no type variables. Inference is:
- *Bidirectional-lite local checking.* `resolve_expected` passes an expected type down. `binding_type` uses the annotation or the initializer type, and `Type::Hole` marks "unknown". Collection literals use contextual typing (`needs_collection_context`, `contextual_arguments`, `probe_contextual_arguments`).
- *One-way call-site matching.* `inference::match_call` matches argument types against parameter types to fill `substitutions: Vec<Option<Type>>`. Conflicts produce `Mismatch::Inconsistent` and unresolved parameters produce `CannotInfer`. It is first-order, with no subtyping, no higher-rank types and no deferred constraints.
- *Overload resolution* (`select_overload`, `resolve_candidates`, `stronger_match`, `specificity`) is interleaved with generic inference.

**What works.** Generic functions, explicit and inferred type args, defaults, labeled-argument shape errors, ambiguity diagnostics. The pieces needed for editor feel are in place.

**Risks that would make later goals hard**
1. **Types are string-identified and lifetime-bound.** `Type::Builtin(&'a str)` and `Applied(&'a str, ..)` identify `List`, `Option`, `Result` and `Int` by name, so a user type named `List` or a shadowed import is a collision risk, and nothing is interned. `Type<'a>` borrows from the source text, so any type that outlives a re-parse has to be re-resolved. A salsa-style or cached design will fight this. Consider interned `TypeId`/`DefId` and an owned `Type` before it spreads further (resolve.rs is already 2.9k lines).
2. **No inference variables or constraint solving.** `Hole` is a placeholder, not a unifiable variable. These will need real unification (or an equivalent constraint pass) as soon as they land:
   - lambdas
   - `let x = []`
   - generic return-type-driven inference
   - `Option`/`Result` construction
   - effect-polymorphic higher-order functions
3. **Overloads plus inference is the most fragile combination.** Overloading by labels and types is a core feature (`callables.md`, tests `selects_overloads_by_labels_and_types`). It makes bidirectional inference with lambdas, where the argument type depends on the chosen overload, and error messages much harder. Swift's type checker is the cautionary tale. Decide how far overloading goes (labels only? types? return type?) before lambdas arrive.
4. **No function types, no sum types, no traits/interfaces.** Effects-in-signatures needs function types to carry an effect set. `throws` needs a sum/`Result`-like type to be "errors as values". Traits or interfaces are needed for `Send`, `NonSuspending` and `where T: ...` in the docs. These are the next three type-system pillars. The AST has no slot for them yet (`Function.error_type` is a single `TypeName`).
5. **Resolution and checking are one pass in one giant file**, with no typed IR (HIR) output. `SemanticModel` stores side tables (`calls`, `locals`, `references`) and no typed tree. A compiler, an effect checker and a formatter will each want the typed tree. Adding a HIR or typed-AST stage now is cheaper than later. It would also be the natural "Nieve IR" the docs mention.

### 3.2 Effects and errors in signatures (`throws`, `requires`, `suspend`)

**Today (`semantic/effects.rs`).** Each function has `error_type: Option<Type>`, a single declared type. Each call records an `Effect { caller, target, span, delegation }`. A fixpoint loop propagates `escaping: Vec<HashSet<Type>>` from callee to caller for functions without a declared `throws`, so errors are inferred as a union. A declared error type acts as a ceiling, and a mismatch produces `nv::semantic::escaping_error`. Default expressions and constants cannot throw. Generic errors work via substitution (`throw<E>`). Unreachable code does not add errors (`construction_tests`).
Output is a *string label* (`"throws A | B"`) appended to the signature (`throws_label`). Hover shows it, but it is not a type.

**Good fit:** whole-program-ish fixpoint inference of error sets matches "inferred like Kotlin suspend". It is cheap and the diagnostics are already location-aware.

**Gaps and risks**
1. **The effect set is not part of `Type` or `FunctionInfo`.** It exists as a side table (`escaping`) plus display text, and `models[i].inferred_throws` is for inlay hints. Higher-order functions, function-typed values, overrides and public API compatibility all need the effect set as a first-class value on a function type. As is, `requires` and `suspend` would each need their own fixpoint tables and string labels.
2. **Unions are sets of nominal types with no subtyping.** `throws A | B` is a `HashSet<Type>`. A declared single `E` rejects anything else, with no `catch`/`handle` to remove errors from the set (the docs say `without_errors`, `try`, `try_report`, but no handler syntax exists). Error handling syntax (`try`/`catch`/`match` on a union) is the next big thing. Without `match` and sum types, nothing can consume a typed error.
3. **Inference across module/package boundaries.** The fixpoint is global across all files in one analysis. Across packages you will want the inferred effect set to be part of a *stable exported signature*, not recomputed from bodies (cycles, incremental builds, host-defined functions with no body). The docs already say "public effect compatibility requires specification". Option: infer privately, require or snapshot explicit effects on `pub` functions (Kotlin does something like this for return types, Koka infers everywhere).
4. **Polymorphism over effects needs a representation.** `effect E` generics (docs `effects.md`) means effect rows or effect variables. The cheapest route that fits this fixpoint design is to represent an effect as a `set of atoms + optional row variable` and treat `throws`, `requires` and `suspend` as three lattices in one `EffectSet` struct, so one `merge` / `satisfy` implementation handles all three. `Type::Parameter{function,index,name}` is function-scoped, so a new kind of parameter (`effect E`) can reuse it if you add a kind tag.
5. **Recursion** works only because of fixpoint iteration, and it converges only for finite error sets. Docs call this open.

**Suspend (Kotlin-like, uncolored)**
- The analysis shape is the same as `throws`: suspension is a boolean "may suspend" bit propagated callee to caller (monotone, so the same fixpoint loop works). Call sites do not change syntactically, so the parser is not affected. The risk is in IR and runtime, not the front end.
- **Front-end decisions that will matter:**
  - Whether suspension is inferred only (invisible) or shown (hover, inlay, diagnostics). Kotlin shows a gutter icon. Nieve already has inlay hints and a `throws` label channel, so a `suspend` hint is cheap.
  - Whether a function value (closure) can be `suspend` and how `NonSuspending` constraints (callbacks from host, `defer`, operators, constant initializers) are checked. Without function types with effects, this cannot be expressed.
  - Whether host calls are always suspending by descriptor. They would be, with the Monty-style "suspend and emit typed request" design from `capabilities.md`/`embedding.md`.
- **IR implication:** to get Kotlin-style coroutines the typed IR must have an explicit "suspension point" per call to a suspend function, or a CPS-able control flow. Today there is no IR at all, which is a good moment to choose it.

**Requirements / capabilities (`requires`)**
- Docs model requirements as *named declaration identities, not types* (`requirements.md`). Inference is transitive, mandatory dominates optional. This is the same propagation shape as `throws`: a set of identities flowing up call edges, discharged by `provide`. It slots into the same fixpoint.
- Risk: `DeclarationId` identities are indices into per-analysis vectors (`Function(usize)`), not stable across files, edits or packages. Requirement identities need stable cross-package IDs (path-based `DefId`), which also fixes the type-identity issue in 3.1.
- Capability = requirement + host grant is a good split: the front end only knows names and signatures. Granting happens at the host boundary (see 3.3).

### 3.3 Embeddability (Lua-like ease, Monty-like architecture)

**Monty's shape** (pydantic's Monty, per the docs links): a small interpreter that runs untrusted code with *no ambient authority*. The host registers external functions by name, execution *pauses* at an external call and returns a typed request to the host, and the host resumes it with a result. The VM state can be snapshotted. Resource limits (time, memory, allocations) are enforced by the VM.

**Where Nieve is already aligned**
- The docs for `embedding.md` and `capabilities.md` describe exactly this: host calls suspend the guest and emit typed requests, Rust dispatches, responses are encoded, budgets, snapshots, "descriptors separate from executable callbacks". The effect system (`requires` + `suspend`) is a natural static counterpart.
- The frontend is pure Rust, `unsafe_code = forbid`, no global mutable state apart from the `OnceLock` core library, no I/O in analysis (`analyze_files` takes `(ParsedSource, &str)` pairs). Package discovery (`package.rs`) is the only filesystem-touching code and is separable.
- The core library is Nieve source with intrinsics, which is the natural way to define host modules too: a host module could be a `.nv` declaration file (signatures with `#[host::function("name")]` and no body) plus a Rust callback table.

**Gaps and risks**
1. **No host-descriptor path exists** (`embedding.md` is the only artifact). Today the only way the analyzer learns about a function is parsing `.nv` text, so the simplest consistent design is: a host's API *is* a set of `.nv` declaration files (like the bundled core files) passed in as extra sources. That gives analysis, LSP hover and docs for host APIs for free. The alternative, building descriptors programmatically in Rust, needs a second construction path into `SemanticModel`. Decide which before building either.
2. **No library surface for embedding.** `nieve_frontend` exports analysis types but nothing like `Engine`, `Module` registry, `Host`, or `run`. For a Lua-like embed experience (`lua_State`-style, 5 lines to run a script), plan a separate `nieve` (or `nieve_embed`) crate whose public API is tiny and stable, and keep `nieve_frontend` internal. Currently `nieve_frontend` re-exports its `ast` module and the tree-sitter-bound `ParsedSource`.
3. **tree-sitter as the only parser is a footprint cost.** An embedder compiling scripts at runtime (Lua-style `load(string)`) would need to link `tree-sitter` (C runtime) plus the generated parser (`tree-sitter-nieve` build.rs). This works but adds a C dependency, hurts `no_std`/WASM-lite stories and makes error recovery policy tree-sitter's. Monty is a single pure-Rust crate. Options: (a) accept it; (b) a hand-written recursive-descent parser in `nieve_syntax` used by compiler/embedder, with tree-sitter kept for editor highlighting only (the two grammars must then stay in sync, which is a real cost); (c) keep tree-sitter for both, and make the embedder feature-gated.
4. **`'static` and leaked-lifetime design.** The core `SourceFile<'static>` and `SemanticModel<'a>` borrowing from source strings mean an embedder must keep every source alive for the model's lifetime. That is fine for tools and awkward for a long-lived engine that hot-reloads scripts. Owned IR (interned strings or `Arc<str>`) would help.
5. **Compile-time vs run-time authority.** The docs distinguish them. Nothing is implemented, but note that `scope::import`, `#![...]` directives and `#:` literals are evaluated by the frontend: any future comptime must not widen host access (docs say so).
6. **Where a capability model plugs in:**
   - *static*: `requires` identities in signatures (3.2) plus host-declared requirement names.
   - *link time*: host grants a set of requirement ids to an `Engine` and linking fails if a module's inferred `requires` is not covered. This is a very Monty-like "deny by default" check that the effect inference makes cheap.
   - *run time*: host function call yields `Suspended(request)`.
   The first two need no runtime and could be demonstrated as a CLI command ("this script needs: filesystem, clock") now. That is a good fit for the current stage.

### 3.4 Structured concurrency
Nothing implemented. Docs (`resources.md`) describe `resource_scope`/`coroutine_scope` over a managed lifetime tree with `launch`/`async` as library APIs "over trusted runtime primitives". Front-end implications to decide now:
- Structured concurrency requires *scope-escape checks* (a task handle must not escape its scope). That is a lifetime/region-like analysis the docs call "open". It interacts with the type system (handles typed by scope?) and with the effect system (a scope function removes `suspend` from its callbacks? no; it hosts child tasks).
- Closures that capture bindings, plus `var` captured across tasks, tie into the memory model you are deferring. If lambdas are added now, record capture mode and mutability in the HIR so a later data-race rule is possible.
- If `launch`/`async` are ordinary functions, they need function types with effects and probably a `suspend`-typed lambda parameter. Again function types come first.

## 4. Editor tooling quality

**Strong**
- Feature breadth is high for this stage (see capabilities list). Quick fix code actions (import fix, constant name fix), rename with capture check (`rejects_local_rename_that_would_capture_another_binding`), signature help, contextual field completions in `Self(...)`, import path completion.
- Multi-file and package awareness: `ModuleDocuments::analyze` picks `analyze_package` when the file is in a package, with open buffers overriding disk (Documents map).
- Position handling is isolated (`nieve_lsp/src/position.rs`, UTF-16).

**Weak spots**
1. **Everything is recomputed on every request.** `ParsedSource::semantic()` runs `analyze_files` on each call, and `completions`, `call_signature` and `parameter_type_hints` each call `self.semantic(source)` internally. Combined with `file_callables(...)` and the core `.nv` files added to every analysis (`module.rs` appends bundled core files), the cost is O(project) per keystroke or request. It is fine for example-sized projects and will not scale. A cache keyed by document version (one `ModuleAnalysis` per version, shared by all handlers) is the minimum. A query layer (salsa or a hand-rolled one) is the long term answer, and the lifetime/`usize`-id design (3.1) is the main blocker.
2. **No incremental parse.** `parse` always passes `None` as the old tree and `Documents` uses FULL sync. tree-sitter is fast enough that this matters little, but incremental edits (`Tree::edit`) are an easy later win.
3. **Diagnostics policy hides semantics when syntax errors exist** (`ParsedSource::diagnostics`: semantic diagnostics only when syntax diagnostics are empty, and `analyze_files` replaces model diagnostics with syntax ones). That is reasonable, but it means that with a half-typed line you lose all type errors in the file. Many editors work better if semantic analysis keeps running on the recovered tree. The AST uses `Option` fields (`name: Option<Text>`, `value: Option<Expr>`) for recovery, so the lowering is clearly built for this. The gate could be relaxed.
4. **Error-tolerant parsing depends on tree-sitter ERROR nodes**, which are generic. The code compensates with node-specific hunting (`recovery.rs`, `attribute::missing_part`, `project::missing_part`). That is per-construct work that will grow with each new syntax form. A hand-written parser with explicit recovery rules, or keeping `MISSING` tokens through grammar design, scales better. This is a known tree-sitter tradeoff.
5. **No semantic tokens, no formatting, no workspace symbols, no diagnostics for unused/dead code, no `textDocument/definition` into host APIs** (none yet). Not urgent.
6. **Handlers carry parsed `ParsedSource` clones** (`Document: Clone`), which clone a tree-sitter `Tree` (cheap, ref-counted), fine.
7. **Tests:** frontend unit tests (42 in the semantic suite plus 19 syntax/CLI), LSP tests and a nvim headless task (`nvim:test`). Good for this stage. The examples corpus (`examples/semantics/valid` has only 3 files) is thin for the type checker.

## 5. Docs vs implementation inconsistencies
- **`AGENTS.md` first line is stale**: "playground supports concrete syntax and AST inspection, syntax diagnostics, and same-file LSP hover, definition, and completion". The code is far past that (multi-file packages, rename, references, code actions, inlay, folding, etc.).
- **`docs/architecture.md`** shows `Semantic database -> Compiler -> Nieve IR -> FuseVM` and "semantic database records callable effect sets (typed expected errors, named requirements, suspension)". Only `throws` exists, and as a side table of strings plus a `HashSet<Type>`. There is no "semantic database" as such (just `SemanticModel` vectors), no IR, no CodeObjects, no materialized attributes.
- **Naming drift:** `throws` in code and in `docs/effects.md`/`signatures.md` is a *single* error type on the declaration (`Function.error_type: Option<TypeName>`), whereas docs describe unions of expected errors with `try`, `try_report`, `provide`, `Report`, `Cause`, `Exit`. None of those exist in the grammar. `control.nv` has only `throw`.
- **`docs/errors.md`** (644 lines) and `docs/resources.md` use syntax (`try`, `requires`, `suspend function`, `effects E`, closures `{ ... }` as trailing lambdas) that the grammar cannot parse. They are marked provisional, but several examples read like working code (`function load_user(...)`, `database().find_user(id)`), and `docs/reference/syntax/*` is where the accepted syntax lives. The README links to the syntax reference for "forms the parser supports today", which is the correct separation. Consider a convention (fence tag like ```nieve-sketch vs ```nieve) so tooling and the site can tell them apart. The site highlights fences with the tree-sitter grammar, so sketch fences with unparsable syntax get error highlights.
- **Embedding docs** mention FuseVM as "preferred direction, not a verified integration contract" in several places while `AGENTS.md` states "FuseVM is the planned execution foundation" as a design rule. the owner's stated goal (Lua-like embedding, Monty-like architecture) is a stronger reason to keep that choice explicitly open; it currently reads as settled in `architecture.md` ("Nieve should reuse its instruction and execution infrastructure rather than implement an independent VM").
- **Naming tidy-ups:** `Function.header_start`, `scope_end` and `pub(crate)` AST fields show the AST is shaped by tooling queries (good) but is also a public export (`pub use syntax::ast`), so its shape leaks to consumers.
- **Docs mix "scope::import" directives (`#![scope::import(...)]`) and attribute syntax `#[...]`** with a `use`-style mental model in `modules.md`; check that module docs and `examples` agree. I did not find a hard contradiction, but the import syntax is heavy for the "easy to embed and script" goal (see questions).

## 6. Design questions to discuss next (open, with tradeoffs)
1. **Type identity and the semantic model's shape.** Move to interned, owned `DefId`/`TypeId` now (stable across files/packages, needed by `requires` identities and cross-package effect signatures) or keep index-based, borrowed types until the language settles? *Now* is cheaper to do, and costs momentum on features. *Later* means a rewrite of `resolve.rs` once it is 4-5k lines.
2. **Do you want a typed IR/HIR stage before adding more checking rules?** It would be the single output of resolve+check (typed tree with resolved calls, effect sets, capture info) consumed by the future compiler, formatter and effect checker, and it replaces the `calls`/`locals` side tables. Cost: a refactor now.
3. **How far does overloading go?** Labels only, labels + types, or also return type? It determines whether bidirectional inference with lambdas stays tractable, and whether you want unification (HM-like with holes becoming variables) or a simpler local scheme with required annotations on function boundaries.
4. **What is the representation of an effect?** One `EffectSet { errors, requires, suspends }` lattice carried on function types (and a row variable for `effect E`), versus three separate analyses with separate display. Should private functions infer and public functions require or snapshot explicit effects (stable cross-package ABI vs convenience)?
5. **What does "errors as values" mean at the value level?** `throws` as a checked side channel only (current code), or also reifiable as `Result<T, E>` (the types file already declares `Result`)? Which handlers exist: `try`/`catch`, `match` on union, `recover`? That decides whether sum types and `match` come before effect work.
6. **Which core type-system pillars come first: function types, sum types/`match`, traits/interfaces?** Effects, structured concurrency and `where T: Send` all depend on them. A proposed order is an open question, not a prescription: function types with effects, then sum types and `match`, then traits.
7. **Parser strategy for embedding.** Keep tree-sitter as the single parser (one grammar, C dependency in embedders, recovery by node hunting) or add a pure-Rust parser for compile/embed and keep tree-sitter for editor highlight (two grammars, but a Monty-like single-crate embed story and better recovery control)?
8. **How does a host describe its API?** As `.nv` declaration files (bodyless `#[host::...]` functions, like `compiler::intrinsic` today) or as a programmatic Rust descriptor API? The `.nv` route gives LSP/docs/analysis for free; the Rust route gives a better typed-binding derive experience. A third option is both, with the `.nv` as the source of truth and a macro generating it.
9. **Capability checking before the runtime exists.** Do you want `nieve check --requires` (list the host capabilities a script needs, and fail if the host allow-list does not cover them) as the first embedding feature? It would exercise `requires` inference without any VM.
10. **Suspension visibility.** Inferred and invisible (like Kotlin), shown as an editor hint only, or required in signatures for public functions? Related: are all host calls implicitly suspending, and is there a `NonSuspending` constraint for callbacks and constant initializers?
11. **Semantic analysis with syntax errors.** Should semantic diagnostics keep running when the file has recoverable syntax errors (better live feedback in nvim), or stay gated as now (fewer cascading messages)?
12. **Import ergonomics for scripts.** `#![scope::import(mod::path, members: [a, b])]` is explicit and tooling-friendly but heavy for a Lua-like quick script or REPL. Is there a lighter inline form, or is heaviness acceptable because tooling writes it (the quick fix does)?
13. **Is FuseVM a decision or a candidate?** The docs treat it as both. Does the "Monty-like" goal (snapshotting, resource limits, pause/resume at host calls) shape the IR more than any particular VM?
