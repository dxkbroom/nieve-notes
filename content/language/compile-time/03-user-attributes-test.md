# What user packages can build with declared attributes

This tests the goal behind the magic-removal stack: every attribute is declared in Nieve, and a
user package can write attributes as polished as `scope::import`, with completion, hover and
go-to-definition coming from the declarations. The test drives the real tools against a user
package and compares the result with the bundled `scope::import`. The compiler-side audit is in
[02-compiler-magic-after-stack.md](02-compiler-magic-after-stack.md).

## Setup

- **Compiler.** `origin/main` at `017ce1d`, built in the `nieve-magic-audit` worktree with
  `cargo build --bin nieve`. Tools used: `nieve check <dir> --format json` and
  `nieve lsp completion|hover|definition|signature-help <file> LINE:COL`, each of which starts a
  fresh language server over stdio.
- **Sample package.** `../magic-audit-scratch/userattrs/`, outside the repository:
  - `package.nv`: `#![project::package(userattrs)]`, with no permissions.
  - `src/web.nv`: the attribute library. Two `route` overloads with bodies, `column` with logic,
    bodyless `tag`, two `uses` overloads shaped like `scope::import`, `on_error` (`CallableRef`),
    `check` (`ParamRef`), `expect_lint` (`LintRef`), `serializer` (`TypeRef`) and `trace` for
    statements, match arms, lambdas and parameters.
  - `src/handlers.nv`: the module the references point into, with one private function.
  - `src/main.nv`: uses every attribute on its intended target. It checks clean.
  - `src/inspect.nv`: attribute bodies that call `reflect::fields`, `variants`, `attributes` and
    `items_with`, plus a runtime function that calls `reflect::fields`. It checks clean.
  - `src/bad.nv`: one case per expected error.
  - `src/probe_reflect.nv`: attribute bodies that `throw` what they observe, so `nieve check`
    prints reflection results as `nv::eval::thrown` messages. It is expected to report errors.
- **Completion probes.** `../magic-audit-scratch/probes/` holds one package copy per probe, so
  unfinished input in one probe cannot affect another. `positions.tsv` lists each probe and its
  cursor, and `run.sh` re-runs them all.

The core of the library looks like this:

```nieve
#[meta::doc(#:md("Registers a function as an HTTP route for one method."))]
#[meta::targets([.Function])]
#[meta::retention(.Runtime)]
pub attribute route(_ path: String, method: Method = .Get) -> Route {
    Route(path: path, methods: [method])
}

#[meta::targets([.Function])]
#[meta::retention(.Runtime)]
pub attribute route(_ path: String, methods: Vec<Method>) -> Route {
    Route(path: path, methods: methods)
}

#[meta::targets([.Field])]
pub attribute column(name: String = "") -> String {
    if nv::op::equals(name, "") { "auto" } else { name }
}

#[meta::targets([.Module, .Function])]
pub attribute uses(_ module: ModuleRef, #[refs::within(module)] members: Vec<CallableRef>);
```

## Summary

User attributes are real declarations. Overloads, bodies, defaults, targets, typed references,
documentation and reflection over values on types all work, and most editor features work from
the declarations. In several places the user version of `scope::import` completes better than
the bundled one.

Five things are out of reach:

1. **No user attribute can change scope.** `#![uses(handlers, members: [not_found])]` checks and
   completes like `scope::import`, but `not_found()` stays an unknown function. The scope
   bootstrap only reads `compiler::lang` roles from bundled `lang::` modules (`02`, N6 and N12).
   This is the one gap that comes directly from compiler magic.
2. **Reflection only reaches values on type declarations.** `items_with` finds types only, and
   `attributes(of:)` takes a `TypeRef`, so values on functions, fields, variants, statements, arms
   and lambdas cannot be read back. This is a missing feature.
3. **An attribute cannot see its subject.** A body gets its arguments and nothing about the
   declaration it is attached to, so a `route` attribute cannot check its handler's signature.
   This is a missing feature.
4. **Bodyless values have no type.** `tag` stores an argument record that is only visible as
   `Any`, so it cannot be filtered or read. To read a value, the attribute needs a body that returns
   a declared struct. This is a missing feature.
5. **Diagnostics and some completions are weaker than they could be.** Every argument problem in
   an overloaded attribute becomes "no signature of attribute `route` matches these arguments", and
   several completions fail on unfinished input (see [Editor features](#editor-features)). These
   are tooling gaps, not magic, except the duplicate names in N4.

## Declarations and checking

| Feature | Result | Evidence |
| --- | --- | --- |
| `pub attribute` in a user package | works | `web.nv` |
| Overloads chosen by labels | works | `route(..., method:)` and `route(..., methods:)` |
| Defaults (`method = .Get`, `name = ""`) | works | `main.nv` |
| Body with `if` and `nv::op::equals` | works | `column` |
| Body calling a `#[meta::comptime]` function | works | `uses_comptime` in `probe_reflect.nv` |
| Body calling an ordinary function | error | `uses_plain`: `attribute_body` |
| Generic attribute (`same<T>`) | works | `probe_reflect.nv` |
| User meta-attribute on an attribute | works | `stable` on `versioned` |
| Body rejects a value with `throw` | works | `port(0)`: `nv::eval::thrown` |
| Non-constant argument | error, generic | `route(make_path())` |
| Wrong target | works | `route on Struct`: `annotation_target` |
| Repeated non-repeatable attribute | accepted | `#[tag("a")] #[tag("b")]` |
| `meta::retention(.Runtime)` | accepted, no effect | flag only |
| `compiler::lang` or `compiler::intrinsic` | rejected | no trusted permission |

- **Compile-time logic works and reports well.** `attribute port(_ value: Int) -> Int` with
  `throw("port must be positive")` reports "compile-time expression threw: port must be positive" at
  `#[port(0)]`. Only a `String` payload is printed. `throw(count)` with an `Int` prints no detail.
- **Argument errors are vague.** A wrong argument type (`route(42)`), an unknown label
  (`verb:`), a non-constant argument (`make_path()`), both labels at once, a private member in
  `uses(handlers, members: [hidden])` and an unknown module (`uses(nowhere, ...)`) all report "no
  signature of attribute ... matches these arguments". The declared `non_constant_argument`
  diagnostic is not used here. The bundled import reports `private_member` for the same mistake,
  because its arguments go through the scope bootstrap rather than overload resolution.
- **No repeat control.** There is no `meta::repeatable`, so an author cannot say that an
  attribute may appear once.
- **Trusted forms are walled off, as intended.** `#[compiler::lang("scope_import")]` on a user
  attribute reports "this package lacks the trusted permission required by the compiler
  attribute". `#[compiler::intrinsic(...)]` reports `invalid_intrinsic`, and
  `#[op::most_specific]` is refused for overload preference.

## Typed entity references

| Reference | Validation | Hover | Definition | Completion |
| --- | --- | --- | --- | --- |
| `ModuleRef` | works | none | none | works (`hand` gives `handlers`) |
| `#[refs::within(module)]` | works | n/a | n/a | members of that module only |
| `CallableRef` | works, accepts a type | works | works | bare names only |
| `TypeRef` | works | works | works | works, with `module::` paths |
| `ParamRef` | works | works | works | once the annotation is closed |
| `LintRef` | works, rejects errors | works | works | once closed, or with a short name |

- **Validation.** `unknown `CallableRef` name `handlers::missing``, `unknown `ParamRef` name
  `nope``, `unknown `TypeRef` name `not_a_type`` and `not_a_lint` for `nv::semantic::unknown_name`
  are all reported as `nv::annotation::*` codes. `#[refs::within(name)]` on a `String` parameter
  reports "within requires a reference parameter and an earlier ModuleRef parameter".
- **`CallableRef` accepts a struct.** `#[on_error(handlers::Json)]` checks clean, because a struct
  name is callable as its initializer. With an empty argument, completion offers every callable in
  scope, including attributes, types and prelude functions, which is too wide.
- **`ModuleRef` arguments have no hover or definition**, in user and bundled attributes alike
  (`#![uses(handlers, ...)]` and `#![scope::import(web, ...)]` both return null).

## Targets

| Target | Accepted | Name completion filtered | Hover on the attribute |
| --- | --- | --- | --- |
| Function, struct, enum variant | yes | yes | yes |
| Field | yes | yes (`column`, `tag`) | yes |
| Module (`#![...]`) | yes | yes | yes |
| Statement | yes | yes (`trace`, `expect_lint`, `lint::*`) | yes |
| Match arm | yes | not probed | yes |
| Lambda | yes | not probed | no, hover returns null |
| Parameter | yes | not probed | not probed |
| Attribute declaration | yes | yes (`stable`) | not probed |

## Stored values and reflection

The probes in `src/probe_reflect.nv` throw what they observe. The observed values:

| Query | Result |
| --- | --- |
| `items_with<Route>()` with `route` on two functions | 0 items |
| `attributes<Any>(of: User)` with `tag` and `serializer` | 2 values |
| `fields<User>()`, first `name` | `id` |
| `variants<Status>()` | 2 variants |
| `items_with<Table>()`, then `attributes<Table>(of: item)` | 2 values, first `users` |
| `attributes<Route>(of: main::get_user)` | error: unknown name |
| `reflect::fields<User>()` in a runtime function | type-checks; no backend runs it |

- **Values on types work end to end.** `#[table("users")]` on a struct returns `Table(name:)`, and
  another attribute's body can find it with `items_with<Table>()` and read `value.name`.
- **Everything else is write-only.** Values on functions (`route`), fields (`column`), variants,
  statements, arms and lambdas are stored but cannot be queried. There is no
  `attributes(of: Field)` and no `CallableRef` form of `of:`.
- **Bodyless values are untyped.** `tag` and `serializer` show up only under `attributes<Any>`,
  and an `Any` value has no fields to read.
- **Hover does not show values.** Hovering `User` or `get_user` shows the declaration source, not
  the evaluated `Route` or `String` values. Bundled contracts are the exception (`02`, T4).

## Editor features

Positions and raw results are reproducible with `probes/run.sh`.

| Probe | User attribute | Bundled equivalent |
| --- | --- | --- |
| Name: `#[ro` | both `route` overloads, with label snippets | `#![s` lists all `scope::*` overloads |
| Labels: `route("/x",` | `method:`, `methods:` | `scope::import(handlers, `: `as:`, `members:`, `types:` |
| Enum case: `method: .` | `Delete`, `Get`, `Post` | n/a |
| Module: `uses(hand` | `handlers` | `handlers` |
| Members: `uses(handlers, members: [` | `Json`, `crashed`, `not_found` | adds `Entry`, local `a` and prelude names |
| Types: `uses(handlers, types: [` | `Json` | not probed |
| Hover and definition on a member | work | work for functions, null for attributes |
| ParamRef: `check(` unclosed | nothing | n/a |
| ParamRef: `check()]` closed | `id`, `name` | n/a |
| LintRef: `expect_lint(` | five lints | `lint::allow(` unclosed: unrelated names |
| LintRef closed | five lints | five lints |
| CallableRef: `on_error(handlers::` | nothing, open or closed | n/a |
| TypeRef: `serializer(handlers::` | `handlers::Json` | n/a |
| Targets: `meta::targets([.` | nothing unclosed; 20 cases closed | same reader |
| Signature help in `route("/x",` | null | null |
| Unfiltered name list | each name three times | `nv::` and `lang::` hidden |

- **Overloads are first-class in the editor.** Hover on `#[route("/users")]` shows the
  single-method overload and its documentation. Hover on `#[route("/users", methods: [...])]` shows
  the other one, and go-to-definition jumps to the chosen overload in `web.nv`.
- **The user import completes more accurately than the bundled one.** `uses(handlers, members: [`
  offers exactly the public callables of `handlers`. The bundled `scope::import(handlers, members:
  [` also offers `Entry`, prelude callables (`is`, `not`, `throw`, `try`, `try_report`, `widen`) and
  `a`, a function in the current file. The difference is the scope bootstrap (`02`, N6).
- **Unfinished annotations lose argument completion.** `#[check(` offers nothing until the `)]`
  is typed. `#[lint::allow(` and the package-qualified `#[userattrs::web::expect_lint(` fall back
  to unrelated functions and types while unclosed. The short imported name `expect_lint(` works
  either way. Bundled and user attributes behave the same, so this is recovery, not magic.
- **Duplicate names.** With an empty prefix, a user attribute is offered as `column`,
  `web::column` and `userattrs::web::column`. Bundled attributes get a spelling filter that hides
  `nv::` and `lang::` forms (`02`, N4).

## Gaps and their cause

| Gap | Cause | What would close it |
| --- | --- | --- |
| User attributes cannot import or bind names | magic: N6, N12 | Scope effect keyed on a declared return type |
| Values on non-type items unreadable | missing feature | `attributes(of:)` over any reference kind |
| No access to the annotated subject | missing feature | A subject parameter or `reflect::subject()` |
| Bodyless values untyped | missing feature | A synthesized record type per attribute |
| No `meta::repeatable` | missing feature | Declare it in `nv::lang::meta` |
| Retention has no effect | missing backend | Emit `.Runtime` values |
| Vague overload errors | tooling | Report the best candidate's failure |
| `CallableRef` accepts types | language choice | Decide whether initializers count |
| `CallableRef` path completion empty | tooling | Reuse the `TypeRef` path completer |
| `ModuleRef` hover and definition | tooling | Resolve the argument to the module file |
| Lambda attribute hover | tooling | Index lambda annotations |
| Unclosed annotation completion | tooling | Recovery in `annotation_argument.rs` |
| No signature help for attributes | tooling | Treat annotations as calls |
| No value display on hover | tooling | Render stored values like contracts |
| Duplicate completion names | magic: N4 | One visibility rule for all packages |
| Only comptime helpers in bodies | design | Keep, but name the cause in the error |
| `throw` shows only `String` payloads | tooling | Render any payload |

The answer to the original question: a user can declare an attribute that looks and completes like
`scope::import` today, and in member completion it is more accurate. It cannot do what
`scope::import` does. Closing that gap is the scope-effect change ranked first in `02`.
