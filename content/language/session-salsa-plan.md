# Nieve: Session/Snapshot on salsa, plan and PR stack

Read-only study of `/home/kbroom/dxkbroom/Projects/tries/2026-11-28-nieve/nieve` (main `b4c57e8`). Nothing was changed there.
Salsa facts below come from crates.io and a shallow clone of `salsa-rs/salsa` master.

## 0. Salsa today (design target)

- **Version:** latest is `salsa 0.28.7` (2026-11-28), still pre-1.0. It has `rust-version = 1.95`, and the repo pins rustc 1.100 in `mise.toml`, so there is no MSRV issue.
- **Unstable flag:** default features include `salsa_unstable` ("FIXME: remove before 1.0"). Expect API churn at every 0.x minor, so pin an exact version (`salsa = "=0.28.7"`) and wrap salsa behind one crate (section 1). The recent 0.28.x changelog adds opt-in SIEVE eviction, cancellation fixes and `cycle_initial` receiving the previous provisional value.
- **Database:**
  - `#[salsa::db] #[derive(Clone)] struct Db { storage: salsa::Storage<Self> }`, plus an optional `trait Db: salsa::Database` supertype. This is the `examples/calc/db.rs` pattern.
  - `Clone` makes a handle for another thread. `StorageHandle` is the `Send` form for moving a db across threads.
- **Inputs:**
  - `#[salsa::input] struct X { #[returns(ref)] text: String }` gives `X::new(db, ..)`, readers `x.text(db)`, and setters `x.set_text(&mut db).with_durability(Durability::HIGH).to(v)`.
  - Setters need `&mut db`. Salsa blocks until all other db clones finish, after first cancelling them (see below). This is exactly Session = `&mut`, Snapshot = clone.
- **Tracked functions:** `#[salsa::tracked(returns(ref))] fn parse(db: &dyn Db, f: SourceFile) -> Parse`. Returns must be `Clone + Eq` (or `no_eq`). Use `returns(ref)` or `returns(copy)` to avoid clones.
- **Tracked structs:** `#[salsa::tracked] struct Foo<'db> { .. }` are created inside tracked fns, with identity based on creation order and fields flagged `#[tracked]`.
- **Interned:** `#[salsa::interned] struct Name<'db> { #[returns(ref)] text: String }` gives `Copy` IDs. Equality is a pointer compare.
- **Durability:** `Durability::{LOW, MEDIUM, HIGH, NEVER_CHANGE}`. A tracked fn that read only HIGH inputs is skipped without walking dependencies when a LOW input changes. `NEVER_CHANGE` is available for the bundled core. In practice HIGH on core and host API is fine, because a Session can still replace them.
- **Cancellation:** a write (`set_*(&mut db)`) bumps the revision, and other handles' in-flight queries unwind with `salsa::Cancelled`. Wrap Snapshot queries in `Cancelled::catch(|| ..)` (there is also `CancellationToken`, per-db). The LSP and embedder map this to LSP `ContentModified` and `Err(Cancelled)`.
- **Cycles:**
  - By default a cycle panics.
  - Fixpoint is opt-in with `#[salsa::tracked(cycle_fn = f, cycle_initial = g)]`.
  - `cycle_initial(db, id, Option<&T>) -> T` gives the bottom value. `cycle_fn(db, &Cycle, &last, value) -> T` can clamp.
  - Max 200 iterations, then panic.
  - Every possible cycle head needs `cycle_initial` and the lattice must be monotone with finite height.
  - `cycle_result` is the alternative for a fixed fallback.
- **Accumulators** (`#[salsa::accumulator]`, `fn::accumulated::<Diag>(db)`) are the idiomatic way to collect diagnostics, but they are awkward with fixpoint cycles. See PR 11 for the recommendation.
- **Tests:** `salsa::Event` logging (`EventKind::WillExecute`) is how salsa itself asserts reuse. We use it to prove incrementality.

## 1. Crate layout

Dependency direction, top depends on bottom:

```mermaid
flowchart TD
  N["nieve (bin)"] --> S
  L["nieve_lsp"] --> S
  E["nieve_embed (later)"] --> S
  S["nieve_session<br/><small>Session, Snapshot, salsa Db, ide queries</small>"]
  S --> A["nieve_analysis<br/><small>salsa inputs, interned, tracked queries; the compiler front end</small>"]
  A --> X["nieve_syntax"]
  A --> C["nieve_core_lib"]
  A --> B["nieve_base"]
  X --> T["tree-sitter-nieve"]
```

| Crate | Responsibility | Source today |
|---|---|---|
| `nieve_base` (new, tiny) | `FileId`, `PackageId`-agnostic helpers, `Diagnostic`, `Span`/`TextRange`, `LineIndex` (moved from `nieve_lsp/src/position.rs`), `VfsPath` (canonical path newtype). No salsa, no tree-sitter | `crates/nieve_frontend/src/diagnostic.rs`, `source_files.rs`, `nieve_lsp/src/position.rs` |
| `nieve_syntax` | Parsing only, with no semantics. Owns `Parse { tree, errors }`, `parse(text, old: Option<&Tree>)`, `Tree::edit`, node kinds, and tree-sitter queries (`highlights.scm`, held in a `LazyLock<Query>` or per-thread, see 2.5). Syntax-only features (highlights, folding, selection, syntax diagnostics from `recovery.rs`). Owned AST (`ast/`) and `ast::lower`. `SyntaxPtr`/`AstId` | `crates/nieve_frontend/src/syntax.rs`, `syntax/*.rs` (recovery, highlight, folding, selection, tree, attribute, project), `syntax/ast.rs`, `syntax/ast/lower.rs`; `crates/tree-sitter-nieve` stays a separate crate |
| `nieve_core_lib` | The bundled `.nv` files as data: `pub const CORE: &[(&str, &str)]` (the current `SOURCES`) and `CORE_PACKAGE_MANIFEST`. No parsing, no `OnceLock`, no temp-dir materialization. Exists so analysis crates need not `include_str!` a sibling dir | `crates/nieve_frontend/nv/` (`op.nv numeric.nv types.nv control.nv prelude.nv package.nv`), `semantic/core.rs` (SOURCES only) |
| `nieve_analysis` | All salsa items: `#[salsa::input]` (`SourceFile`, `PackageData`, `SessionConfig`, `HostApi`), interned (`Name`, `DefId`, `TypeId`...), tracked queries (`parse`, `item_tree`, `module_scope`, `signature`, `infer_body`, `function_effects`, `diagnostics`). The `Db` trait. Pure: no `std::fs`, no `std::env`. Module split follows the current `semantic/` files: `hir/` (item tree, lowering), `scope/` (from `imports.rs`, `module.rs`), `ty/` (from `types.rs`, `builtins.rs`), `infer/` (from `inference.rs`, `resolve.rs` bodies, `records.rs`, `operations.rs`, `literals.rs`), `effects/` (from `effects.rs`) | `crates/nieve_frontend/src/semantic/*` |
| `nieve_session` | `Session` (long-lived, `&mut`, owns the `Db`), `Snapshot` (cloned `Db`, `Send`, immutable view, all IDE queries), `Change` batching, `Vfs` trait (filesystem abstraction, default `StdVfs`), workspace/package discovery (disk reads happen here and feed inputs), `Cancelled` handling. IDE-level queries (hover, completion, symbol_at, rename, fixes, signature help, inlay) over `nieve_analysis` | `crates/nieve_frontend/src/package.rs`, `syntax/{symbol,signature_help,inlay,import_completion,field_construction,argument_label,contextual_call,call}.rs`, `semantic/{import_fix,constant_name}.rs`, `ModuleAnalysis` accessors |
| `nieve_docs` (optional split) | `documentation.rs` and `build.rs` TOPICS catalog (`docs/reference` -> `const TOPICS`). Not salsa-related; this is a const table, not a global | `crates/nieve_frontend/src/documentation.rs`, `build.rs`, `src/cli/docs*.rs` |
| `nieve_lsp` | Protocol only: `lsp-server`, lsp_types conversion, open-document tracking, `didChange` to `Change`, file watching, `Cancelled` to `ContentModified`. Holds one `Session`, hands `Snapshot` to a worker for each request | `crates/nieve_lsp/src/server*.rs`, `documents.rs` (shrinks heavily), `probe.rs` |
| `nieve` (bin) | CLI. Builds a `Session` once per command, loads roots, takes a `Snapshot`. `check`, `tree`, `ast` go through it | `src/cli/*.rs`, `src/report*` |
| `nieve_markdown` | Unchanged | `crates/nieve_markdown` |
| `nieve_embed` (later) | The public embedding API. Wraps one `Session` per VM: `Engine::new()`, `engine.register_host(HostApiBuilder)`, `engine.load(src)`, `engine.requires(module) -> RequirementSet`, `engine.check()`, later `engine.compile()` / `run()` via `Snapshot`. Semver-stable surface, hides salsa and tree-sitter. Optional feature to build with no tree-sitter once a pure parser exists | new |

- **Where the old `nieve_frontend` goes:** it is retired in the last PR of the stack. Until then it re-exports from the new crates, so `nieve_lsp` and the CLI keep compiling.
- **Isolating salsa:** only `nieve_analysis` and `nieve_session` depend on `salsa`. Everything else sees plain Rust types (`Snapshot` methods return owned or `Arc` data).
- **Why the split between analysis and session:** `nieve_analysis` is the pure query graph and can be unit-tested with an in-memory `Db` plus event logs. `nieve_session` owns policy (disk, roots, cancellation, discovery). The embedder uses `nieve_session` with a custom `Vfs` or none.
- **A cheaper start:** if 6 crates is too much at once, begin with `nieve_base`, `nieve_syntax`, `nieve_analysis` (+ core data inside it) and `nieve_session`, and split `nieve_core_lib` and `nieve_docs` out later. Section 3 is ordered for this.

### Session / Snapshot API (in `nieve_session`)

```rust
pub struct Session { db: Db, vfs: Box<dyn Vfs>, files: FxHashMap<VfsPath, FileId>, roots: Vec<WorkspaceRoot> }
pub struct Snapshot { db: Db /* cloned handle */ }              // Send + Sync-ish: not Sync, but Send

impl Session {
    pub fn new(options: SessionOptions) -> Self;                 // inserts core files (Durability::HIGH) and an empty HostApi
    pub fn apply(&mut self, change: Change);                     // cancels outstanding Snapshots, then sets inputs
    pub fn set_file_text(&mut self, path: &VfsPath, text: Arc<str>);
    pub fn edit_file(&mut self, path: &VfsPath, edits: &[TextEdit], new_text: Arc<str>); // tree.edit path
    pub fn close_file(&mut self, path: &VfsPath);               // revert to disk text
    pub fn add_workspace_root(&mut self, root: &Path) -> io::Result<WorkspaceId>;
    pub fn remove_workspace_root(&mut self, id: WorkspaceId);
    pub fn set_host_api(&mut self, api: HostApiDescriptor);      // Durability::HIGH
    pub fn snapshot(&self) -> Snapshot;                          // Db::clone
}
impl Snapshot {
    pub fn diagnostics(&self, file: FileId) -> Result<Vec<Diagnostic>, Cancelled>;
    pub fn symbol_at(..) / completions(..) / hover(..) / call_signature(..) / ...
    pub fn requires(&self, module: ModuleRef) -> Result<RequirementSet, Cancelled>;
    pub fn check_against_host(&self, package: PackageId) -> Result<Vec<Diagnostic>, Cancelled>;
    pub fn lower(&self, package: PackageId) -> Result<ir::Program, Cancelled>;   // later
}
```
Each Snapshot method wraps its body in `Cancelled::catch`. `Session::apply` takes `&mut self`, which makes salsa cancel and wait for live clones, so there is no extra locking.

## 2. Salsa model

### 2.1 Fixing the borrow problem (the heart of the design)

Today's blockers, with the source of each:

| Problem | Where | Replacement |
|---|---|---|
| `ast::SourceFile<'a>`, `Text<'a>{ text: &'a str }`, `TypeName<'a>` borrow the source | `syntax/ast.rs`, `ast/lower.rs` | **Owned AST** with `SmolStr`/interned `Name` and `TextRange` spans (no `&str`). `Arc<ast::SourceFile>` returned from a tracked fn. Cost is small: AST is lowered from the tree once per edit |
| `Type<'a>`: `Builtin(&'a str)`, `Applied(&'a str, Arc<[..]>)`, `Struct{index,name}`, `Parameter{function,index,name}` | `semantic/types.rs` | `#[salsa::interned] struct Ty<'db> { kind: TyKind<'db> }` with `enum TyKind<'db> { Builtin(Primitive), Adt(AdtId<'db>, Args<'db>), Param(TypeParamId<'db>), Hole(InferVar), Fn(FnTy<'db>), Error }`. `Builtin(&str)` becomes `Primitive` (enum from `#[compiler::primitive("...")]`) or `AdtId` for core types like `List`, so name collisions go away |
| `DeclarationId::{Function(usize), Struct(usize), Local(usize), Parameter{function,parameter}...}` are indices into per-analysis `Vec`s | `semantic/model.rs` | `#[salsa::interned] FunctionId<'db> { module: ModuleId, name: Name, disambiguator: u32 }` (overloads need the disambiguator, from the position among same-name items in the item tree), `StructId`, `ConstId`, `FieldId{owner,index}`, `TypeParamId{owner,index}`. Locals/params are `LocalId` = index inside one `Body`, never global. Cross-body references go through the owner `DefId` |
| `Function<'a>`, `Struct<'a>` read directly from AST in `resolve.rs` | `semantic/resolve.rs` (2.9k lines) | `item_tree(file) -> Arc<ItemTree>`: flat, owned, position-independent list of declarations with `AstId`s (see below). The signature and body queries take `FunctionId` |
| Per-file `SemanticModel` with `declarations/references/locals/calls/effects/inferred_throws/diagnostics` side tables, built in one pass | `semantic/model.rs` | Split by query: `signature`, `body_resolution` (locals/refs per function), `infer_body` (call resolutions and types), `function_effects`, `diagnostics`. Position-indexed reads (`symbol_at`) walk the per-body result |
| `ModuleAnalysis.models` + `core_files: Vec<usize>` + `appended_core` index math | `semantic/module.rs` | Core files are ordinary `SourceFile` inputs in a `core` `PackageId`. A `package_graph` edge makes every package depend on `core` implicitly. `appended_core` and `bundled_source` disappear |
| Spans are `Range<usize>` into whichever file | everywhere | `FileRange { file: FileId, range: TextRange }` at the Snapshot boundary; inside, `TextRange` in one file |

**`AstId` / syntax pointer, so incremental edits don't invalidate everything.** Items in `ItemTree` carry `AstId<N> { file: FileId, index_in_kind: u32, kind: ... }`, or a `SyntaxPtr { kind, range }` that is re-found in the current tree. Bodies are lowered lazily with `body(db, FunctionId) -> Arc<Body>`, which re-parses only that function's node (via `ast_id_map(file)` -> node). Because `item_tree(file)` returns an `Eq` value that excludes ranges of the bodies, an edit inside a function body leaves `item_tree`, `signature` and every other function's queries cached. That is the rust-analyzer technique (the "item tree + AstIdMap" trick).
This also gives a place for the "AST has no node IDs" gap noted in the first review: `Expr` nodes get `ExprId` (arena index inside one `Body`), with a `BodySourceMap` from `ExprId` to `TextRange`, so inlay hints and rename work off ranges while inference results key off stable `ExprId`s.

**Identity of interned names:** `Name<'db>` (interned text) for identifiers. Keep `Text` spans separately; names compare by pointer.

### 2.2 Inputs

```rust
#[salsa::input]
pub struct SourceFile {
    pub path: VfsPath,                       // canonical; identity key for PackageId deduping
    #[returns(ref)] pub text: Arc<str>,
    pub origin: FileOrigin,                  // Disk | Open{version} | Bundled(CoreModule)
}

#[salsa::input]
pub struct PackageData {                     // one per canonical root path, deduped by Session
    pub root: VfsPath,
    #[returns(ref)] pub manifest: Option<SourceFile>,   // package.nv
    #[returns(ref)] pub files: Vec<SourceFile>,         // sorted by path; changes on add/remove file
    #[returns(ref)] pub dependencies: Vec<DependencySpec>, // resolved by Session from manifests, see 2.3
    pub kind: PackageKind,                   // Core | Host | User
}

#[salsa::input(singleton)]
pub struct SessionConfig {
    #[returns(ref)] pub packages: Vec<PackageData>,       // the graph nodes, sorted by PackageId
    #[returns(ref)] pub workspaces: Vec<WorkspaceData>,   // groupings with roots (see 2.3)
    pub core: PackageData,                                // High durability
    pub host: HostApi,                                    // High durability
}

#[salsa::input]
pub struct HostApi {                         // see 2.6
    #[returns(ref)] pub declarations: Vec<SourceFile>,    // bodyless .nv descriptor files
    #[returns(ref)] pub grants: RequirementGrants,         // used only by check_against_host/link
}
```
Durability: core files and `HostApi` are written with `Durability::HIGH` (use `NEVER_CHANGE` for core if you never plan hot-swap; I would use HIGH because tests swap core variants). Disk-loaded package files MEDIUM, open buffers LOW. That way a keystroke in one buffer never re-validates the core library's queries.

### 2.3 Package graph, workspaces, `PackageId`

- `PackageId` is a Session-level `#[salsa::interned] PackageId<'db> { root: VfsPath }`, or just the `PackageData` input's salsa ID. The Session maintains `FxHashMap<VfsPath, PackageData>`, so the same canonical path reached through two workspace roots (or via a `source: workspace()` dependency) yields one package. Canonicalization is done in the Session, not in queries (`std::fs::canonicalize` appears today at `package.rs:90,195`, `documents.rs:234,272`, `src/cli/check.rs:55,86,153`, `probe.rs:54`, and must stay out of queries).
- Today's discovery code: `Package::discover/at/name_at/source_root` (`package.rs`) and the `#![project::package(name)]`/`#![project::dependency(name, source: workspace())]` directives read through `ParsedSource::project_directives`. These move to `nieve_session::discovery`. They read disk and produce `PackageData` inputs. `package_graph` itself is a tracked query:

```rust
#[salsa::tracked(returns(ref))]
pub fn package_manifest(db: &dyn Db, pkg: PackageData) -> Arc<Manifest>;      // parses package.nv via `parse`, extracts name + dependencies
#[salsa::tracked(returns(ref))]
pub fn package_graph(db: &dyn Db, cfg: SessionConfig) -> Arc<PackageGraph>;   // edges by name resolved among cfg.packages + core; cycles reported as diagnostics (cycle_result)
pub fn workspace_packages(db: &dyn Db, ws: WorkspaceData) -> Vec<PackageData>;
```
- **Workspaces** are `WorkspaceData { root: VfsPath, members: Vec<PackageData> }`, only a grouping (`workspace.nv`, `examples/workspaces/resize`). A Session holds several, and a package may belong to several. Only the package graph (edges from `dependency(..)` directives) drives resolution. `source: workspace()` is resolved by looking up the dependency name among the packages of the same workspace.
- **Stale-manifest edge case:** `semantic/module.rs:314` reads `package.nv` with `std::fs::read_to_string` inside analysis. This becomes a read of `pkg.manifest(db)` (an input), which also fixes unsaved-manifest correctness.

### 2.4 Query surface (first set)

```rust
// --- syntax (nieve_syntax / nieve_analysis) ---
#[salsa::tracked(returns(ref))]
fn parse(db: &dyn Db, file: SourceFile) -> Parse;                // { tree: tree_sitter::Tree, errors: Vec<SyntaxError> }; Eq by (text hash + tree sexp?) see note
#[salsa::tracked(returns(ref))]
fn ast_file(db: &dyn Db, file: SourceFile) -> Arc<ast::SourceFile>;     // owned AST from lower()
#[salsa::tracked(returns(ref))]
fn item_tree(db: &dyn Db, file: SourceFile) -> Arc<ItemTree>;     // items without bodies, with AstId
#[salsa::tracked(returns(ref))]
fn syntax_diagnostics(db: &dyn Db, file: SourceFile) -> Vec<Diagnostic>;

// --- module / scope ---
#[salsa::tracked(returns(copy))]
fn module_of(db: &dyn Db, file: SourceFile) -> ModuleId<'_>;      // path within package, from file path vs source_root
#[salsa::tracked(returns(ref))]
fn module_items(db: &dyn Db, m: ModuleId<'_>) -> Arc<ModuleItems<'_>>;   // declared functions/structs/types/consts/operations (interned DefIds)
#[salsa::tracked(returns(ref))]
fn module_scope(db: &dyn Db, m: ModuleId<'_>) -> Arc<Scope<'_>>;         // imports (imports.rs) + core prelude + exports; import diagnostics here
#[salsa::tracked]
fn resolve_name(db: &dyn Db, m: ModuleId<'_>, name: Name<'_>) -> Resolution<'_>; // optional, cached lookups

// --- signatures ---
#[salsa::tracked(returns(ref))]
fn function_signature(db: &dyn Db, f: FunctionId<'_>) -> FnSig<'_>;       // params (label/binding/default expr id), ret Ty, declared throws, type params
#[salsa::tracked(returns(ref))]
fn struct_data(db: &dyn Db, s: StructId<'_>) -> StructData<'_>;           // fields, initializers (records.rs)
#[salsa::tracked]
fn builtin_info(db: &dyn Db, ty: AdtId<'_>) -> Option<BuiltinInfo>;       // replaces builtins.rs::builtin_type_info OnceLock<HashMap>
#[salsa::tracked(returns(ref))]
fn overload_set(db: &dyn Db, m: ModuleId<'_>, name: Name<'_>) -> Vec<FunctionId<'_>>;  // build_families in resolve.rs:599

// --- bodies ---
#[salsa::tracked(returns(ref))]
fn body(db: &dyn Db, f: FunctionId<'_>) -> (Arc<Body>, Arc<BodySourceMap>);      // lowers only that fn node
#[salsa::tracked(returns(ref))]
fn infer_body(db: &dyn Db, f: FunctionId<'_>) -> Arc<InferenceResult<'_>>;        // types of exprs/locals, resolved calls (ResolvedCall), local diagnostics, call effect edges recorded as CallEdge{callee: FunctionId, substitutions}
#[salsa::tracked]
fn infer_const(db: &dyn Db, c: ConstId<'_>) -> ...; 
#[salsa::tracked]
fn infer_default(db: &dyn Db, f: FunctionId<'_>, param: u32) -> ...;               // default-argument expressions (check_defaults at resolve.rs:113)

// --- effects ---
#[salsa::tracked(cycle_fn = effects_cycle, cycle_initial = effects_bottom, returns(ref))]
fn function_effects(db: &dyn Db, f: FunctionId<'_>) -> EffectSet<'_>;             // see 2.5

// --- diagnostics ---
#[salsa::tracked(returns(ref))]
fn file_diagnostics(db: &dyn Db, file: SourceFile) -> Vec<Diagnostic>;           // syntax if any (current policy) else semantic
#[salsa::tracked(returns(ref))]
fn package_diagnostics(db: &dyn Db, pkg: PackageData) -> Vec<(SourceFile, Vec<Diagnostic>)>;
```

Notes:
- **`parse` and incremental parsing.** The old tree is not a salsa dependency (it would make queries impure). Two accepted patterns: (a) store `Arc<Parse>` per file in the **Session** and pass the edited tree in via the input as a *hint field*: `SourceFile { text, #[returns(ref)] prev_tree: Option<TreeHint> }`, where `parse` uses it only when its text hash matches. Result must depend only on `text`, so equal text always produces the same tree. (b) Parse outside salsa in the Session (`Session::edit_file` calls `tree.edit` + `parser.parse(new, Some(&old))`) and store the resulting `Parse` as an input field, with the tracked layer starting at `ast_file`. I recommend **(b)**: it is simpler, keeps salsa pure, and matches what rust-analyzer does for incremental reparse (parse happens in the db, but they make no impure reads). Tradeoff: parsing runs on the Session thread, which is fine (tree-sitter reparse is sub-millisecond) but it means the embedder using `set_file_text` takes a full parse unless it passes edits. `Tree` is `Clone` and `Send`, but not `Eq`, so equality for early cutoff uses the AST value (`ast_file` returns `Arc<ast::SourceFile>` with `Eq`), not the tree.
- **Early cutoff** is the payoff of owned `Eq` outputs: a whitespace or comment edit changes `parse`, but `item_tree` and everything downstream compares equal and is reused. Make sure `ItemTree` does not hold absolute offsets (hold `AstId` indices), otherwise every edit above a function invalidates it.
- **Overloads** require `module_scope` to hand back a *set* per name. Selection stays inside `infer_body` (the `select_overload`/`resolve_candidates` code in `resolve.rs:1674,1795`). Only the candidate signatures are queries, so editing one overload body does not invalidate callers' type-checks.
- **Unification:** `infer_body` is where an `InferenceTable` with real variables (today `Type::Hole`) should live, internal to the query, and zonked into `Ty` on output. This is the place to introduce unification later. It is a local change after the ID work.

### 2.5 `throws`/effects as a cycle-aware query

Today (`semantic/effects.rs::check`): a global `while changed` loop over `models[*].effects` computing `escaping: Vec<HashSet<Type>>`, then labels as strings and a separate `reaches()` DFS for initializer delegation cycles.

Salsa shape:

```rust
#[derive(Clone, PartialEq, Eq, Default)]
pub struct EffectSet<'db> {            // a join-semilattice, finite height per package
    errors: BTreeSet<Ty<'db>>,         // order-stable, finite given finite types in the program
    requires: BTreeSet<RequirementId<'db>>,   // later
    suspends: bool,                    // later (monotone bit)
}

fn effects_bottom(_: &dyn Db, _id: salsa::Id, last: Option<&EffectSet<'_>>) -> EffectSet<'_> { last.cloned().unwrap_or_default() }
fn effects_cycle(_: &dyn Db, _c: &salsa::Cycle, last: &EffectSet<'_>, new: EffectSet<'_>) -> EffectSet<'_> { last.join(&new) }  // enforce monotone growth

#[salsa::tracked(cycle_fn = effects_cycle, cycle_initial = effects_bottom, returns(ref))]
fn function_effects(db, f) -> EffectSet<'_> {
    let sig = function_signature(db, f);
    if let Some(declared) = sig.throws { return EffectSet::declared(declared) }        // the ceiling: no need to look at the body for the caller's view
    let mut acc = EffectSet::default();
    for edge in infer_body(db, f).call_edges() {                                     // direct throws from `throw` intrinsic + callee effects
        acc.join_in(function_effects(db, edge.callee).substitute(&edge.substitutions));
    }
    acc
}
```
- Declared `throws` are the cycle breaker for most real recursion, and the fixpoint handles the rest (mutual recursion without annotations).
- **Every possible cycle head needs `cycle_initial`.** Only `function_effects` participates, because `infer_body` must not call it. Keep the dependency one way: `infer_body` records `CallEdge`s but does not look at callee *effects*. Effect-based diagnostics (`escaping_error` at `effects.rs:~120`) move to `function_effect_diagnostics(db, f)` that runs after, so `infer_body` does not need `cycle_initial`.
- **Substitution of generic errors** (`CallTarget::errors` at `effects.rs:19`, `throw<E>`) is done on read, through `EffectSet::substitute(&Subst)`.
- Fixpoint cap is 200 iterations in salsa; the lattice height here is bounded by the number of error types, which is fine. Document that `requires` and `suspend` join into the same struct so they ride the same cycle.
- **Initializer delegation cycles** (`nv::semantic::initializer_cycle`) are a different, graph-level check. Use `#[salsa::tracked(cycle_result = ...)]` or an explicit DFS over `struct_data(..).initializers` rather than a fixpoint, and return the diagnostic.
- Effect labels shown in hover (`throws_label`) are rendered at the Snapshot boundary from `EffectSet`, not appended to signature strings in the model.

### 2.6 Host API as a high-durability input

- Descriptor option chosen here (to confirm with the owner, question 3): a host API is a set of bodyless `.nv` declaration files (like `control.nv`'s `throw` with `#[compiler::intrinsic]`), plus a Rust-side table mapping descriptor names to callbacks that the *embedder* keeps (not part of salsa; callbacks are not `Eq`). `HostApi.declarations: Vec<SourceFile>` enters the package graph as package `host` (like `core`), visible to user packages by import path (`engine::world`, per `docs/embedding.md`).
- Because descriptors are ordinary source files, `signature`, `infer_body`, and hover/diagnostics for host calls work with no special path, and `requires` extracted from a script is a query over `function_effects`.
- Grants are not part of analysis, only of `check_against_host`: `fn missing_grants(db, pkg) -> Vec<(RequirementId, Span)>`.
- Changing the host API with `set_host_api` is a HIGH-durability write, so every query that read it recomputes, and queries that never touched it (core library, unrelated packages) are skipped.

### 2.7 OnceLock/global inventory (found by `rg OnceLock|static|thread_local|LazyLock|Box::leak` over `src crates tests`)

| # | Location | What it is | Replacement | PR |
|---|---|---|---|---|
| 1 | `semantic/core.rs:22` `PARSED: OnceLock<Vec<ParsedSource>>` (fn `parsed()`) | Bundled core parse trees (panics on invalid core) | Core files are `SourceFile` inputs, parsed by `parse` | 2, 6 |
| 2 | `semantic/core.rs:40` `ASTS: OnceLock<Vec<SourceFile<'static>>>` (fn `asts()`) | `'static` AST for core; source of the `'static` lifetime leak | `ast_file(db, core_file)` | 2, 6 |
| 3 | `semantic/core.rs:161` `MATERIALIZED: OnceLock<Option<Vec<PathBuf>>>` (+ `materialize()` that writes the core to `std::env::temp_dir()/nieve-core-<pid>-<ts>`) | Fakes real paths for go-to-definition into core | Virtual `VfsPath`s (`nieve-core:///types.nv`); LSP converts to a `file:` or custom scheme at the edge, and `Snapshot::file_text(FileId)` serves content. No temp files | 2, 7 |
| 4 | `semantic/builtins.rs:20` `TYPES: OnceLock<HashMap<String, BuiltinTypeInfo>>` (fn `builtin_type_info`, returns `&'static`) | Primitive/builtin type metadata derived from core ASTs, keyed by name | `builtin_info(db, AdtId)` / `core_types(db) -> Arc<CoreTypes>` tracked | 3, 6 |
| 5 | `syntax/highlight.rs:22` `QUERY: OnceLock<Query>` | Compiled tree-sitter highlight query (include_str of `editors/nvim/queries/nieve/highlights.scm`) | Not analysis state: a true constant. Keep as `LazyLock` in `nieve_syntax` (a `Query` is `Sync`), documented as the one permitted process-global | 1 (keep) |
| 6 | `semantic/records.rs:20` `builtin_aliases: HashMap<String, &'static BuiltinTypeInfo>` | Not a global but holds #4's `&'static` | `CoreTypes` lookup | 3 |
| 7 | `crates/nieve_frontend/build.rs` -> `documentation::TOPICS` (`const`) | Static docs table | Stay `const`; not session state | n/a |

No `thread_local!`, `LazyLock`, `Box::leak` or `static mut` exist; `unsafe_code` is forbidden workspace-wide.
Core is bundled with `include_str!("../../nv/src/*.nv")` at `core.rs:12-16` and path constants `PATHS` (`concat!(env!("CARGO_MANIFEST_DIR"), ...)` at `core.rs:~153`). These hold build-machine paths in the binary (they are used to point go-to-definition at the real file when it matches). They are replaced by the virtual-path approach.

### 2.8 Where other impurity lives today
- `semantic/module.rs:~314` reads `package.nv` from disk inside analysis (see 2.3).
- `package.rs:34` (`name_at`) reads and parses a manifest, and falls back to a hand-rolled `lines().strip_prefix("#![project::package(")` parser.
- `Documents::module()` in `nieve_lsp/src/server/documents.rs` rebuilds the whole file set, merging open buffers and disk (`load_file`, `std::fs::read_to_string`), then `analyze()` per request. All of it becomes Session state.

## 3. PR stack

Rules for every PR: `cargo test --workspace` and `mise run test:cli` pass, no behavior change unless stated, `mise run lint` clean.
Legend: P = can run in parallel with its siblings at the same level.

**Stage A: prep (no salsa; each PR is a refactor with the existing tests as the proof)**

1. **`nieve_base` + `FileId` + `VfsPath`.** Add `FileId(u32)` and a canonical `VfsPath` newtype. Move `Diagnostic` (`diagnostic.rs`), `LineIndex`/position logic (`nieve_lsp/src/position.rs`), and `is_source_file` into `nieve_base`. Replace bare `file: usize` in public APIs (`ModuleAnalysis::diagnostics(file)`, `symbol_at`, `references`, ...) with `FileId` newtype wrappers (internal `usize` kept). *Tests:* existing suites unchanged; add unit tests for `VfsPath` canonicalization (symlink, `..`, case). *Risk:* low, mechanical. **Parallel with 2 and 3.**
2. **Remove the temp-dir core materialization and the `'static` AST.** Make core a function `core_sources() -> &[CoreFile{ path: VfsPath("nieve-core:/...") , text }]` with no `OnceLock<Vec<SourceFile<'static>>>`; parse per analysis. Delete `MATERIALIZED`, `materialize()`, `PATHS`/`env!("CARGO_MANIFEST_DIR")`. `bundled_source`/`appended_core` now return the virtual path + text; LSP definition into core serves the text via a `nieve-core:` URI (or materializes lazily in the LSP only, in `nieve_lsp`, not the frontend). *Tests:* existing `definition` tests; new: go-to-definition on `Int`/`throw` returns a bundled-file location and no file is written to temp (assert via a `TMPDIR` pointing to an empty dir). *Risk:* medium-low (nvim "open definition in core file" UX changes if the editor needs a real file; fall back to LSP-side materialization). Parallel with 1, 3.
3. **Type identity: `Type` becomes `'static`-free and name-collision safe.** Replace `Builtin(&'a str)`/`Applied(&'a str, ..)` with `Type::Builtin(Primitive)` / `Type::Adt(AdtKey, Arc<[Type]>)` where `AdtKey = (module_path, name)` (owned or interned later). Remove `builtin_type_info`'s `OnceLock<HashMap>` and `builtin_aliases: &'static`: compute `CoreTypes` once per analysis and pass it down. *Tests:* existing resolve tests; new `examples/semantics` case where a user declares `type List` and a local `List` does not shadow core generics. *Risk:* medium (`types.rs`, `resolve.rs`, `collections.rs`, `records.rs`, `operations.rs` touch `Type`). Parallel with 1, 2; conflicts with 4, so land 3 first.
4. **Owned AST.** `Text<'a>` -> `Text { text: SmolStr/Arc<str>, span }` (or `Name` + span), drop all `<'a>` from `ast.rs`, `lower.rs`, `FunctionInfo<'a>`, `SemanticModel<'a>`, `ModuleAnalysis<'a>`, `Symbol<'a>`/`Completion<'a>` and the tooling modules. Lowering is checked by a golden test (`nieve ast` output unchanged). *Tests:* `tests/cli.rs`, `nieve ast` golden outputs on `examples/**`, all syntax and semantic tests. *Risk:* high in line count, low in logic (pure type change, compile-driven). Do this on its own and review by compile. After this PR `ParsedSource` has no lifetime coupling to source text.
5. **Owned IDs for declarations.** Replace `DeclarationId` index variants with a stable `DefKey` value (`{ file: FileId, kind, ordinal_among_kind }` for items; `{ owner: DefKey, index }` for params/fields/type params; `LocalId` per-body). Keep the same vectors internally. *Tests:* existing; new: rename/references stability when an unrelated function is inserted above (IDs of later functions shift in vector terms but `DefKey` should not change when ordinals are per-name, so use `(name, overload_ordinal)` for functions). *Risk:* medium (`resolve.rs` `build_function`, `model.rs`, LSP rename/refs).
6. **Make analysis pure: no `std::fs` in `semantic/`.** Pass manifests and file lists in as plain inputs (`AnalysisInput { files, manifests, layout }`), moving the `package.nv` read at `module.rs:314` and `Package::name_at` out of the analysis path. Drop core `OnceLock`s #1, #2, #4 by constructing `CoreAnalysisInput` per call (cache with `OnceLock<Arc<..>>` is *not* allowed here). *Tests:* existing; new test using an in-memory package (no disk) producing the same diagnostics as the disk version in `examples/packages/*`. *Risk:* low-medium. Depends on 2, 3.

**Stage B: introduce crates and salsa (feature-parity, query by query)**

7. **Crate split without salsa.** Create `nieve_syntax`, `nieve_analysis` (still the old one-pass algorithm), `nieve_session` (stub), `nieve_core_lib`; move files per section 1; `nieve_frontend` temporarily `pub use`s everything. *Tests:* all existing, unchanged. *Risk:* low (moves only, but merge conflicts with open PRs; land fast).
8. **Add salsa and the `Db` with inputs only.** `salsa = "=0.28.7"` in `nieve_analysis`; define `Db`, `SourceFile`, `PackageData`, `SessionConfig`, `HostApi` (empty). `parse` and `ast_file` as tracked queries *backing the existing API*: `ParsedSource::ast` calls the query internally for a throwaway in-memory db. *Tests:* new incremental test with `salsa::Event` logging: editing a file's text re-executes `parse` once and does not re-execute `ast_file` for other files; durability test: change a LOW file, assert no re-execution of core `ast_file` (HIGH). *Risk:* medium (first salsa contact, MSRV and unstable-flag churn; pin exact version).
9. **`Session`/`Snapshot` in `nieve_session`, CLI first.** Session owns the Db and a `Vfs`; `set_file_text`, `add_workspace_root` (does `Package::discover`), `snapshot()`. `nieve check`, `tree`, `ast` use it. Analysis still calls the old whole-package function, but now fed from inputs through one tracked query `package_analysis(pkg) -> Arc<ModuleAnalysisOwned>` (coarse, one big query). *Tests:* CLI corpus; Session unit tests: two roots resolving to the same canonical package yield one `PackageData`; `apply` while a Snapshot is live cancels it (`Cancelled::catch` returns `Err`). *Risk:* medium. This PR gives incrementality for free at package granularity, then Stage C refines it.
10. **Package graph as queries.** `package_manifest`, `package_graph`, `workspace_packages`, dependency edges with `source: workspace()`, core as an implicit dependency, cycle diagnostics. Replace `PackageLayout`, `appended_core`, `core_files` index math in `module.rs`. *Tests:* `examples/packages/*`, `examples/workspaces/resize`; new: a package listed in two workspaces is deduped; manifest edit (unsaved buffer) changes the graph without touching disk. *Risk:* medium. Depends on 9. **Parallel with 11, 12.**

**Stage C: fine-grained queries (each PR moves one stage out of the coarse query)**

11. **`item_tree` + `module_items` + `module_scope` (imports).** Move `imports.rs`/`import_fix.rs` and the top part of `build_function`/`resolve.rs:144-600` (declaration collection, `build_families`) behind queries; diagnostics for imports/duplicates become `module_scope` diagnostics. *Tests:* existing import/duplicate tests; salsa-event test: editing a function body does not re-execute `item_tree`/`module_scope` of that file or any importer. *Risk:* medium-high (biggest split of `resolve.rs`). Depends on 4, 5, 10.
12. **`function_signature`, `struct_data`.** Build `FnSig`, `StructData` queries (labels, defaults, type params, declared `throws`). *Tests:* signature/hover tests; event test: editing a body leaves signatures cached. *Risk:* medium. **Parallel with 13 if file ownership is respected (`records.rs` vs `resolve.rs` body code).**
13. **`body` + `infer_body` (per function) with an internal `InferenceTable`.** Per-body resolution, overload selection, `match_call` (`inference.rs`) inside. Output `InferenceResult` with `ExprId`-keyed types plus `BodySourceMap`; `CallEdge`s recorded. Keep type holes as today but behind the table API so unification can land later without touching callers. *Tests:* all `resolve::tests`, `construction_tests`; event test: edit one function body re-executes `infer_body` only for that function and its callers' *signatures* are untouched. *Risk:* highest (core of the checker). Depends on 11, 12.
14. **`function_effects` as a fixpoint query.** Replace `effects.rs::check` with the cycle query in 2.5; move labels to rendering at the Snapshot boundary; initializer cycle check as its own query. *Tests:* `custom_initializers_control_construction_and_propagate_errors`, `unreachable_code_is_reported_and_does_not_add_escaping_errors`; new: mutual recursion without annotations converges; declared `throws` is a ceiling; edit a leaf's `throw` and see only dependents re-execute. *Risk:* medium (salsa cycle API is newest/least stable; keep the old fixpoint behind a test oracle for one PR: run both and assert equal, then delete). Depends on 13.
15. **`file_diagnostics` / `package_diagnostics` (collect, not accumulate).** Plain tracked functions that union per-query diagnostic vectors, preserving today's policy (`ParsedSource::diagnostics`: syntax errors suppress semantic ones). I recommend plain vectors over `#[salsa::accumulator]` here, because accumulators interact poorly with fixpoint participants. *Tests:* `examples/syntax/invalid`, `examples/semantics/invalid` goldens. *Risk:* low. Depends on 14.

**Stage D: IDE/LSP on Session**

16. **Snapshot IDE queries.** Move `symbol_at`, `references`, `rename`, `completions`, `call_signature`, `parameter_type_hints`, code actions off `ParsedSource` onto `Snapshot` methods; they call tracked queries instead of `semantic()` per request. Add per-file `symbol_index` query for references/rename. *Tests:* existing LSP tests (`nieve_lsp` unit tests, `probe`), plus the 1/50 benchmark: 50-file package, edit one body, assert < N `WillExecute` events. *Risk:* medium. **Parallel with 17 (different crates) after 15.**
17. **LSP on Session + incremental parse.** `Documents` shrinks to open-file bookkeeping; `didOpen/didChange/didClose` map to `Session` calls; switch capability to `TextDocumentSyncKind::INCREMENTAL`, translate UTF-16 ranges to byte edits (reuse `position.rs`) and call `tree.edit` + `parser.parse(new, Some(&old))` in `Session::edit_file`; run requests on a worker pool with `Snapshot`, map `Cancelled` to `ContentModified`; watch `package.nv`/`workspace.nv`/`.nv` file changes (`workspace/didChangeWatchedFiles`) and call `apply`. *Tests:* the existing `unsaved_export_updates_importers_without_leaking_into_sibling_files` (documents.rs) must still pass; new: incremental edit sequence yields identical trees/diagnostics to full reparse (property test over random edits to `examples/**`); a request in flight during `didChange` returns `ContentModified`; `nvim:test` headless. *Risk:* medium-high (concurrency, edit translation, UTF-16 off-by-one). Depends on 9, 15.
18. **Semantic diagnostics policy follow-up (optional).** Show semantic diagnostics even with recoverable syntax errors (open question 7 of the first review). Small once 15 exists. Parallel with 16/17.

**Stage E: host API and embedding**

19. **`HostApi` input + host package.** `Session::set_host_api(HostApiDescriptor)` (declaration files as sources, `Durability::HIGH`), `host` package in the graph, `requires` rendering. If `requires` is not in the language yet, this PR exposes `Snapshot::host_calls(module)`: the transitive set of host functions reachable from a module (via `CallEdge`s), which is the same fixpoint shape and lets `requires` slot in later. *Tests:* script calling `engine::world::spawn` type-checks against a descriptor and fails when the descriptor changes signature; event test: replacing the host API re-executes only queries that read it; `nieve check --host descriptors.nv`. *Risk:* medium (descriptor design decisions, see questions). Depends on 10, 14.
20. **`nieve_embed` skeleton.** `Engine` wrapping a `Session` (no VM): `register_host`, `load`, `check`, `requires`/`host_calls`, error type with spans. Examples crate with a 15-line embed. *Tests:* doctests, example run in CI. *Risk:* low. Depends on 19.
21. **Retire `nieve_frontend`.** Delete the re-export shim; update `AGENTS.md` (stale first line noted in the earlier review) and `docs/architecture.md` to reflect Session/Snapshot. *Risk:* low.
22. **(Later) IR lowering query `lower(db, pkg) -> ir::Program`** and VM (FuseVM or other). Outside this plan, but `Snapshot::lower` is the hook.

Dependency summary and parallelism:
```mermaid
flowchart TD
  A["1, 2, 3, 4<br/><small>3 before 4</small>"] --> B["6"] --> C["7"] --> D["8"] --> E["9"] --> F["10"]
  P5["5<br/><small>after 4</small>"]
  F --> G["11"] --> H["12"] --> I["13"] --> J["14"] --> K["15"]
  F -.->|"10 parallel with 11 prep"| G
  K --> L16["16"]
  K --> L17["17"]
  K --> L18["18"]
  J --> M["19"]
  F --> M
  M --> N["20"] --> O["21"]
```
Safe parallel groups: {1, 2, 3}; {5 after 4, in parallel with 6}; {10, and the design work for 11}; {12 and parts of 11 if files are disjoint}; {16, 17, 18}; {19 after 14, parallel with 16/17}.

Minimum viable path to a Session with incremental parse (if you want the editor win early): 1, 2, 3, 4, 6, 7, 8, 9, 17. Query granularity (11-15) can follow.

## 4. Risks of this plan (cross-cutting)
- **Salsa 0.x churn:** pin `=0.28.7`; confine to two crates; budget a "bump salsa" PR per minor. `salsa_unstable` is on by default.
- **`Eq` outputs:** salsa early cutoff only helps if outputs implement `Eq` cheaply. `Arc<ItemTree>` equality compares by value, so keep these small and avoid spans where possible.
- **Cycle API only supports monotone lattices:** if `requires`/`suspend` ever need non-monotone logic (handlers removing effects, `without_errors`), the fixpoint has to be restructured as "effects of body, then handling applied after the call edge", not inside the cycle. Design handlers as per-edge transforms from the start (`CallEdge.handled: EffectMask`).
- **Single Session `&mut`:** a long Snapshot query blocks `apply` until it finishes or cancels; check `db.unwind_if_revision_cancelled` is hit often enough in `infer_body` loops (salsa checks on each query fetch; add manual checks in overload search).
- **Tree-sitter `Tree` is not `Eq`/hashable:** never make it a tracked function's return. Compare ASTs instead (see `parse` note).
- **Owned AST allocation cost:** negligible at this scale; revisit with arenas if profiling says so.

## 5. Open questions for the owner
1. **Interned vs plain IDs in PR 3/5:** are you OK doing the owned-ID refactor (PRs 3-5) *before* salsa, as plain `DefKey` values that later become `#[salsa::interned]`? It costs an extra rewrite of the call sites in `resolve.rs` but keeps each PR reviewable. The alternative is to jump to salsa (PR 8) and do owned IDs as interned types in one big PR.
2. **Where does parsing happen?** Option (b) in 2.4 (Session parses and passes `Parse` in as input) vs (a) parse as a pure tracked query with a hint. (b) is simpler and I recommend it; the trade is a slightly less "pure" graph and an embedder loading many files pays parse cost on the calling thread.
3. **Host descriptor form:** `.nv` declaration files only, or also a programmatic Rust builder that *generates* the declarations? Does the host package live at import paths chosen by the embedder (`engine::world`) or under a fixed `host::` root?
4. **Core library durability:** `HIGH` (can be swapped in tests or by a future "language edition" feature) or `NEVER_CHANGE` (faster, immutable per process)?
5. **LSP definition into bundled core files:** is a `nieve-core:` virtual URI acceptable in nvim (needs a `BufReadCmd`-style handler in `editors/nvim`) or should the LSP lazily write core files to a cache directory as today?
6. **Multi-root semantics:** if the same package is reachable from two workspaces with *different* dependency resolutions (`source: workspace()` resolved against different member sets), is that an error, or does the Package identity include the resolving workspace? I assumed one `PackageId` per canonical path and an error on conflict.
7. **Do we keep the "syntax errors suppress semantic diagnostics" policy** while moving to queries (PR 15), or flip it (PR 18)?
8. **Parallel Snapshots:** is it fine for `nieve check` over a workspace to use rayon across packages (salsa supports parallel queries on cloned handles; the `rayon` feature is on by default), or do you want deterministic single-thread output first?
9. **Crate naming:** `nieve_session` vs putting Session/Snapshot in `nieve_analysis` and calling it `nieve_ide`. rust-analyzer splits `hir`/`ide_db`/`ide`. Preference on the number of crates (the plan has 6 new ones; a 4-crate variant is noted in section 1).
10. **Embedding thread model:** one Session per VM, but must a Snapshot be `Send` to run on another thread while the VM mutates the Session (cancellation then makes the checker abort), or is the VM single-threaded and the Snapshot just a convenience?
11. **Public ID stability:** should `FileId`/`PackageId` be stable across a Session's lifetime (needed if the embedder stores them), or are they only valid for the Snapshot that returned them?
12. **Bumping the first review's item:** do you want `Ty` to include function types and effect sets now (so PR 13 produces them), or keep PR 13 a strict behavior-preserving port and add them in a later PR?
