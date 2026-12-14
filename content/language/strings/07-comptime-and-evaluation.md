# 07. Compile time and the evaluator

Part of the [strings proposal](00-overview.md). Previous:
[06 Display and Debug](06-display-and-debug.md). Next: [08 tooling](08-tooling.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.

## Examples

### Interpolation in constants and attributes

```nieve
const PORT = 8080;
const ROOT = "http://localhost:\(PORT)/v1";
const PADDED = "port \(PORT, width: 6, fill: '0')";

#[meta::doc(Markdown "Listens on **\(PORT)**.")]
function serve() -> Unit {}
```

- `ROOT` is `"http://localhost:8080/v1"` and `PADDED` is `"port 008080"`. Both are computed by the
  checker, so a later use of either is a constant.
- The holes are a literal and an earlier constant, the same inputs a constant accepts today.
- The doc attribute takes a `Markdown` value, so a hole in a prefixed `Markdown` literal needs no
  new attribute rule.

### Literal bodies build their own messages

```nieve
pub literal version(_ source: nv::lang::literals::TextLiteral) -> Version
    throws nv::lang::literals::LiteralError
{
    let text = nv::lang::literals::decode_text(source);
    match Version::parse(text) {
        .Some(version) -> version,
        .None -> throw(LiteralError::Malformed("not a version: \(quoted(text))")),
    }
}
```

The body runs under the evaluator, so `"\(quoted(text))"` runs there too. The message appears at the
use of `#:version("1.x")` with the code `nv::eval::thrown`.

### What is rejected

```nieve
function lookup(_ id: Int) -> String {
    const LABEL = "id \(id)";              // nv::semantic::nonconstant_initializer
    LABEL
}

#[meta::doc(Markdown "At \(now())")]       // nv::semantic::compile_time_helper: now is not comptime
function stamped() -> Unit {}

const HUGE = "\(BIG, width: 2000000)";     // nv::eval::limit: over the 1 MiB value limit
```

## How the evaluator runs a literal

The checker resolves every `interpolate` overload first, with ordinary name, overload and type
resolution, and only then evaluates the lowered code. `docs/comptime.md` says the same for attribute
arguments. Evaluation never picks an overload; it runs the one that was chosen.

```nieve unchecked
// const ROOT = "http://localhost:\(PORT)/v1"; evaluates this block:
{
    var $b = String::begin(literal_length: 20, interpolations: 1);
    $b.append_literal("http://localhost:");
    interpolate(&$b, PORT);
    $b.append_literal("/v1");
    String::finish($b)
}
```

## Rules

### What the evaluator learns

1. **Current.** The evaluator supports integer arithmetic, boolean and string comparison, string
   concatenation, `if`, `match`, local bindings and assignment, `for` over lists, enum and record
   construction and field reads, and calls to intrinsics and to `#[meta::comptime]` helpers. Its
   budget is `FUEL_LIMIT = 10_000` steps and `DEPTH_LIMIT = 128` nested calls, and no string may
   exceed 1,048,576 bytes (`crates/nieve_analysis/src/eval/`).
2. **Proposed.** Four additions make the lowering run unchanged.

| Addition | Today | Change |
| :--- | :--- | :--- |
| `var` parameters and `var self` | a comptime helper's parameters must be immutable (`docs/comptime.md`) | the call passes the place's value in and writes the result back |
| String builder | `StringBuilder` is a struct with a `Vec<String>` | a builder is a string built so far; `append` and `build` are intrinsics |
| Text formatting | none | integer, float, char and bool formatting intrinsics, shared with the run-time implementation |
| Unicode queries | none | scalar, grapheme and case-mapping intrinsics for `chars`, `graphemes`, `upper`, `lower`, `normalize`, `lines` |

3. **Proposed.** Write-back is exact because Nieve already has value semantics and exclusive access.
   A `var` argument is a place that nothing else can read during the call, so passing the value in
   and storing the final value back is indistinguishable from borrowing it. The evaluator needs one
   new call form with a write-back list; it does not need references.
4. **Proposed.** A `comptime` helper may now have `var` parameters and a `var self` receiver. Its
   other restrictions are unchanged: no host callbacks and no suspension.
5. **Proposed.** The lowering of a literal in a compile-time context is the same HIR as at run time.
   There is no second implementation of interpolation for constants.

### Which literals are evaluated

6. **Proposed.** A hole in a `const` initializer is valid when it would be valid as a constant
   initializer by itself: a literal, an earlier constant, or a `#:` call. The overloads chosen must
   all be `#[meta::comptime]`, otherwise the error is the existing
   `nv::semantic::compile_time_helper`. A hole that is not constant is
   `nv::semantic::nonconstant_initializer`.
7. **Proposed.** In an attribute argument, in a literal body, and in a `#[meta::comptime]` helper,
   the holes may be any evaluable expression: parameters of the helper, locals, calls to other
   helpers. This is the rule for all evaluated code today.
8. **Proposed.** The target must be evaluable as well. `begin`, `append_literal`, `finish` and every
   chosen `interpolate` overload are `#[meta::comptime]`, and `Build` must be a set of errors the
   context can report. `String` and `Markdown` are. A target that is not (a builder using a host
   call) is evaluable only at run time, and using it in a constant is
   `compile_time_helper` at the literal.
9. **Proposed.** `InterpolationSegments.check_segment` ([03](03-typed-interpolated-literals.md)) is
   `#[meta::comptime]` and runs once per text part when the literal is checked, whether or not
   the literal itself is evaluated.

### Limits

10. **Proposed.** Each lowered call costs one unit of fuel like any call, plus the callee's own
    steps. A literal with `k` holes costs about `3k + 2` units before the callees, so the
    10,000-step budget allows thousands of holes in one literal. The budget is shared by everything
    one constant, attribute argument, or literal body evaluates, as nested calls already do.
11. **Proposed.** The 1 MiB string limit applies to `append` and `build`. Exceeding it is
    `nv::eval::limit` at the literal, the code `Concatenate` already reports. Evaluation depth
    counts one level per nested literal.
12. **Proposed.** Appending at compile time copies the string built so far, so a literal with
    `k` holes costs O(k * n) bytes moved. The limit bounds it, and the evaluator is not the
    run-time path. The run-time `StringBuilder` stays an amortized O(n) buffer
    ([04](04-text-types.md#stringbuilder)).

### Folding at run time

13. **Proposed.** The checker may fold a literal whose holes are all constants and whose overloads
    are `comptime`, in a function body as well as in a constant. The result is identical, so folding
    is an optimization and has no diagnostics of its own. It is skipped when the folded string would
    exceed the value limit.
14. **Proposed.** Plain literals are not re-decoded. The decoded text of one literal token is a
    cached query result keyed by the token, shared by the checker, the evaluator and
    `decode_text`.

### Phases and bootstrap

15. **Proposed.** The order for one body is: parse; resolve names; resolve `interpolate` and
    `FromInterpolation` for each literal; infer and check types; lower; evaluate if a compile-time
    context requires it. Lowering needs resolution, so it is part of body inference
    (`infer_body`), not of parsing.
16. **Proposed.** The bundled package may use interpolation in its own declarations once `Display`,
    `StringBuilder` and `FromInterpolation for String` are declared in it. The lang roles are
    resolved lazily, so no declaration order is required. A bundled declaration that interpolates in
    a `#[meta::doc(...)]` argument is fine for the same reason.

### Performance budget

17. **Proposed.** The cold-check benchmark on the 8,000-function input already sits at its limit
    (294 ms measured against 285 ms in the last magic-removal PR), so this batch has two acceptance
    checks. First, the existing input, with no holes, stays within noise (3 percent) of the base
    after the lexer change in PR 1. Second, a new input with the same 8,000 functions, each with one
    interpolated literal of three holes, stays within 5 percent of the existing input. A body edit
    still runs one inference.
18. **Proposed.** Lowering is memoized per body and overload resolution per (builder type, value
    type, label set) within a body. Neither is cached across bodies, so there is no package-wide
    index and nothing for an edit to invalidate beyond the bodies that used the changed overload.

## Repo notes

- `docs/comptime.md` lists the supported evaluator constructs and the nesting limit. Rule 2 adds to
  that list and rule 4 removes the "parameters must be immutable" restriction for `var`.
- `crates/nieve_analysis/src/eval/mod.rs` models `Statement::Assign` for local `var` bindings but
  not for fields or parameters, and returns `ErrorKind::Unsupported` otherwise. Rule 3 is the
  missing case.
- Today `String` intrinsics in the evaluator are `string.concat`, `string.equals` and
  `string.less_than`, plus `literal.decode_text`. The new intrinsics use the same hook names
  (`string.*`, `char.*`, `text.format_*`) and the same `#[compiler::intrinsic("...")]` attribute in
  nv.
- `docs/typed_literals.md` §7 requires that literal validation run in `nieve check` without optional
  editor services. The segment hook in [03](03-typed-interpolated-literals.md) does.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | Interpolation lowers to ordinary nv code that the evaluator runs unchanged | Proposed |
| 2 | The evaluator supports `var` parameters by write-back | Proposed |
| 3 | Builders, formatting and Unicode queries are evaluator intrinsics | Proposed |
| 4 | A constant's holes are valid constant initializers; overloads must be `comptime` | Proposed |
| 5 | Attribute arguments and literal bodies accept any evaluable hole | Proposed |
| 6 | `literal` callables still never take holes ([03](03-typed-interpolated-literals.md)) | Proposed |
| 7 | Run-time folding is an unobservable optimization | Proposed |
| 8 | Two benchmark checks: unchanged input within 3 percent; interpolation input within 5 percent | Proposed |
