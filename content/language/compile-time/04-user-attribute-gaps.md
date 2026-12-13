# User attribute gaps

Gaps found while testing what a user package can build with declared attributes. The test and its
evidence are in [03-user-attributes-test.md](03-user-attributes-test.md); the compiler-side
audit is in [02-compiler-magic-after-stack.md](02-compiler-magic-after-stack.md) (item ids
`N*`, `A*`, `B*` below refer to it).

**Status key**

- **Cleanup PR**: covered by the planned cleanup PR (scope bootstrap, readers matched by
  spelling, `nv::lang::<ns>` flattening, manifest signature).
- **Open**: not covered; for a later batch.

**Cause key**: *magic* = the compiler special-cases bundled code; *feature* = the language lacks
it; *tooling* = the language server; *design* = a choice to make.

## Summary

| # | Gap | Cause | Status |
| --- | --- | --- | --- |
| 1 | User attributes cannot bind names | magic | Cleanup PR |
| 2 | Duplicate completion names | magic | Cleanup PR |
| 3 | `meta::targets` and `meta::doc` matched by spelling | magic | Cleanup PR |
| 4 | Values on non-type items are unreadable | feature | Open |
| 5 | An attribute cannot see its subject | feature | Open |
| 6 | Bodyless attribute values have no type | feature | Open |
| 7 | No `meta::repeatable` | feature | Open |
| 8 | Retention has no effect | missing backend | Open |
| 9 | Vague overload errors | tooling | Open |
| 10 | `CallableRef` accepts a struct name | design | Open |
| 11 | `CallableRef` path completion is empty | tooling | Open |
| 12 | `ModuleRef` has no hover or definition | tooling | Open |
| 13 | Lambda attributes have no hover | tooling | Open |
| 14 | Unclosed annotations lose argument completion | tooling | Open |
| 15 | No signature help for attributes | tooling | Open |
| 16 | Hover does not show stored values | tooling | Open |
| 17 | Attribute bodies may call only comptime helpers | design | Open |
| 18 | `throw` shows only `String` payloads | tooling | Open |

Only gaps 1 to 3 are covered by the cleanup PR. The manifest signature (N10) does not affect
user attributes, so it has no row; it is part of the same PR.

## Covered by the cleanup PR

### 1. User attributes cannot bind names

- **Fails:** an attribute declared with the `scope::import` signature checks and completes but
  brings nothing into scope.
- **Example:** `#![uses(handlers, members: [not_found])]`, then `not_found()` is an unknown name.
- **Cause:** scope bootstrap (N6, N12, A10, A11). `ScopeSchema` in `sem/scope.rs` reads only
  `compiler::lang` roles from bundled `lang::` modules and picks the selector by the spelling of
  the parameter type (`Vec`, `String`). Scope effects are trusted-only.
- **Fix:** scope effect keyed on a declared return type, so any package can declare one.
- **Side effect:** the user `uses` already completes members more accurately than the bundled
  `scope::import` (which also offers `Entry`, prelude names and local functions). The same fix
  should remove that difference.

### 2. Duplicate completion names

- **Fails:** with an empty prefix a user attribute is offered three times.
- **Example:** `column`, `web::column` and `userattrs::web::column`. Bundled attributes get a
  spelling filter that hides `nv::` and `lang::` forms.
- **Cause:** namespace flattening (N4, D4): `nv::lang::<ns>` is flattened to `<ns>::` and
  `nv::<ns>::`.
- **Fix:** drop the extra spellings and apply one visibility rule to bundled and user packages.

### 3. Readers matched by spelling

- **Fails:** nothing visible to a user today, but these readers decide behavior from syntax shape
  or type spelling, so a user cannot declare an equivalent meta-attribute.
- **Cause:** `meta::targets` is matched under three spellings and decoded from syntax (N2).
  `meta::doc` has its own reader, completion and duplicate check (N3, A3).
  `default_storage` (A9), `provided_by` and `refs::within` (N7) are read from the syntax tree
  instead of the evaluated value.
- **Example:** `#[collection::default_storage(Foo)]` works only when the argument is a plain name
  in the syntax.
- **Fix:** read the stored `ConstValue` for each role.

## Open

### 4. Values on non-type items are unreadable (B6)

- **Fails:** values on functions, fields, variants, statements, arms and lambdas are stored but
  cannot be queried.
- **Example:** `reflect::attributes<Route>(of: main::get_user)` is an unknown name.
  `items_with<Route>()` with `route` on two functions returns 0 items.
- **Cause:** reflection is limited to type declarations: `items_with` finds types only and
  `attributes(of:)` takes a `TypeRef`.
- **Needs:** `attributes(of:)` over any reference kind, and `items_with` over all item kinds.

### 5. An attribute cannot see its subject

- **Fails:** the body gets its arguments and nothing about the declaration it is attached to.
- **Example:** a `route` attribute cannot check its handler's signature.
- **Cause:** missing feature.
- **Needs:** a subject parameter or `reflect::subject()`.

### 6. Bodyless attribute values have no type

- **Fails:** the stored record is visible only as `Any`, so it cannot be filtered or read.
- **Example:** `pub attribute tag(...)` with no body shows up only in `attributes<Any>`.
- **Cause:** no synthesized record type per attribute. Workaround: give the attribute a body that
  returns a declared struct.
- **Needs:** a synthesized record type per attribute.

### 7. No `meta::repeatable`

- **Fails:** an author cannot say an attribute may appear once; repeats are accepted.
- **Example:** `#[tag("a")] #[tag("b")]` checks clean.
- **Needs:** declare `meta::repeatable` in `nv::lang::meta` and check it.

### 8. Retention has no effect

- **Fails:** `meta::retention(.Runtime)` is accepted and stored, nothing reads it (N15, D20).
- **Cause:** no backend emits runtime values.
- **Needs:** the runtime batch.

### 9. Vague overload errors

- **Fails:** every argument problem becomes "no signature of attribute `route` matches these
  arguments".
- **Example:** `route(42)`, `route("/x", verb: .Get)`, `route(make_path())`, both labels at
  once, a private member in `uses(handlers, members: [hidden])`, `uses(nowhere, ...)`. The declared
  `non_constant_argument` diagnostic is not used. The bundled import reports `private_member` for
  the same mistake because it bypasses overload resolution; gap 1 may change that.
- **Needs:** report the best candidate's failure.

### 10. `CallableRef` accepts a struct name

- **Example:** `#[on_error(handlers::Json)]` checks clean because a struct name is callable as
  its initializer. With an empty argument, completion offers every callable in scope.
- **Cause:** design choice (do initializers count?).
- **Needs:** a decision, then a filter.

### 11. `CallableRef` path completion is empty

- **Example:** `#[on_error(handlers::` offers nothing, open or closed. `TypeRef` completes
  `handlers::Json`.
- **Needs:** reuse the `TypeRef` path completer.

### 12. `ModuleRef` has no hover or definition

- **Example:** `#![uses(handlers, ...)]` and `#![scope::import(web, ...)]` return null for hover
  and go-to-definition on the module argument. User and bundled attributes alike.
- **Needs:** resolve the argument to the module file.

### 13. Lambda attributes have no hover

- **Example:** hover on an attribute attached to a lambda returns null. Other targets work.
- **Needs:** index lambda annotations.

### 14. Unclosed annotations lose argument completion

- **Example:** `#[check(` offers nothing until `)]` is typed. `#[lint::allow(` and
  `#[userattrs::web::expect_lint(` fall back to unrelated names while unclosed. `meta::targets([.`
  offers nothing unclosed and 20 cases closed. The short imported name works either way.
- **Cause:** recovery in `syntax/annotation_argument.rs`. Bundled and user attributes behave the same.

### 15. No signature help for attributes

- **Example:** signature help inside `route("/x",` returns null, as for bundled attributes.
- **Needs:** treat annotations as calls.

### 16. Hover does not show stored values

- **Example:** hovering `User` or `get_user` shows the declaration source, not the evaluated
  `Route` value. Bundled contracts are the exception (T4).
- **Needs:** render stored values the way contracts are rendered.

### 17. Attribute bodies may call only comptime helpers

- **Example:** a body calling an ordinary function reports `attribute_body`.
- **Cause:** design. Keep, but the error should name the cause (the callee is not
  `#[meta::comptime]`).

### 18. `throw` shows only `String` payloads

- **Example:** `throw("port must be positive")` is reported; `throw(count)` with an `Int` prints
  no detail.
- **Needs:** render any payload.

## Not gaps

- User packages cannot use `compiler::lang`, `compiler::intrinsic` or `op::most_specific`. This
  is the intended trust boundary (A15, D10).
- Targets, defaults, overloads, bodies with `if`, `throw`, generic attributes, typed references
  and reflection over values on types all work (see `03`).
