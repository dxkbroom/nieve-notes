# 09. Mutation: `var self`, writable-place parameters, and exclusivity

Part of the [control flow proposal](00-overview.md). `Iterator.next(var self)` in
[07](07-iteration-and-effects-in-traits.md) and the storage types in [08](08-collections.md)
depend on these rules.

## Examples

### `var self` methods

```nieve
pub struct UploadChunk {
    let offset: Int,
    let length: Int,
    var attempts_made: Int = 0,
}

impl UploadChunk {
    function record_attempt(var self) -> Unit {
        self.attempts_made = add(self.attempts_made, 1);
    }

    function attempts(self) -> Int {
        self.attempts_made
    }
}

function retry(_ start: Int) -> Int {
    var chunk = UploadChunk(offset: start, length: 8);
    chunk.record_attempt();
    chunk.record_attempt();
    chunk.attempts()
}
```

- `var self` may assign the struct's `var` fields. `self.offset = 1` stays an error, because
  `offset` is a `let` field.
- A `var self` method needs a writable place: a `var` local, a `var` field reached through one,
  another `var self`, or a `var` parameter.

```nieve
function frozen(_ start: Int) -> Int {
    let chunk = UploadChunk(offset: start, length: 8);
    chunk.record_attempt();
    chunk.attempts()
}
// error[nv::semantic::immutable_receiver]: `record_attempt` takes `var self`,
// but `chunk` is a `let` binding
// help: change `let chunk` to `var chunk`
```

### Writable-place parameters

```nieve
function shift(by var amount: Int, _ step: Int) -> Unit {
    amount = add(amount, step);
}

function swap<T>(_ var a: T, _ var b: T) -> Unit {
    let held = a;
    a = b;
    b = held;
}

function layout() -> Int {
    var offset = 10;
    var other = 3;
    shift(by: &offset, 5);
    swap(&offset, &other);
    offset
}
```

- The declaration puts `var` between the label and the name: `label var name: Type`. The
  positional label `_` is a label, so a positional writable parameter is `_ var a`.
- Every call writes `&` before the argument. The callee's assignments are visible to the caller
  when the call returns.
- `layout` returns `3`: `offset` becomes `15`, then swaps with `other`.

### What `&` accepts

```nieve
function bad_places(_ limit: Int) -> Unit {
    let fixed = 1;
    var offset = 0;
    shift(by: &fixed, 1);
    shift(by: &add(offset, 1), 1);
    shift(by: offset, 1);
    swap(&offset, &offset);
}
// error[nv::semantic::not_writable_place]: `fixed` is a `let` binding
// error[nv::semantic::not_writable_place]: `add(offset, 1)` is a temporary
// error[nv::semantic::missing_ampersand]: `by:` is a writable-place parameter;
// write `&offset`
// error[nv::semantic::exclusive_access]: `offset` is passed as two writable
// places in the same call
```

### Value semantics

```nieve
function copies() -> Int {
    var first = [1, 2, 3];
    var second = first;
    second.push(4);
    first.size()
}
```

- Assignment copies. `copies` returns `3`: `second` is a separate `Vec`.
- Storage types are copy-on-write, so the copy is cheap until one side changes.
- `push(var self, _ value: T)` is a `Vec` method; see [08](08-collections.md).

### Function types, holes, pipelines, and captures

```nieve
type Shifter = function(by var amount: Int, _ step: Int) -> Unit;

function apply(_ action: Shifter) -> Int {
    var offset = 0;
    action(by: &offset, 2);
    offset
}

function shifts() -> Int {
    let by_two: function(by var amount: Int) -> Unit = shift(by: &$, 2);
    var offset = 1;
    by_two(by: &offset);
    add(apply(shift), offset)
}
```

- The mode is part of the function type: `function(by var amount: Int, _ step: Int) -> Unit` is
  not the same type as `function(by amount: Int, _ step: Int) -> Unit`.
- A `$` hole in a writable slot is `&$`, and the remaining parameter keeps `var`.

```nieve
function bad_flow(_ step: Int) -> Unit {
    var offset = 0;
    offset |> shift(by: $$, step);
}
// error[nv::semantic::pipeline_var_slot]: a pipeline passes values; `by:`
// needs a writable place. Call `shift(by: &offset, step)` directly

function bad_capture(by var amount: Int) -> function() -> Unit {
    { amount = add(amount, 1); }
}
// error[nv::semantic::var_capture_escapes]: this lambda escapes, so it
// cannot capture the writable-place parameter `amount`
```

- A lambda that is called in place may capture and assign a `var` parameter
  ([05](05-return-give-and-calls-in-place.md)).

## Rules

1. **`var self`.** A receiver written `var self` may assign `var` fields of `self`, call other
   `var self` methods on it, and pass it as `&self`. `let` fields stay read-only.
2. **Writable places.** A `var` local; a `var` field reached through a writable place; `self` in a
   `var self` method; a `var` parameter. A `let` binding, a `let` field, a temporary, and a call
   result are not writable (`not_writable_place`).
3. **Calling `var self` methods.** Only on a writable place. Otherwise `immutable_receiver`, with
   the fix-it to change `let` to `var`. `Type::method(&value)` is the qualified form.
4. **Parameter syntax.** `label var name: Type`. The `var` comes after the external label, so
   `_ var name` for a positional one and `var name` when the label equals the name.
5. **Call syntax.** A writable-place argument is `&place`, always. Leaving out `&` is
   `missing_ampersand`, and `&` on a non-writable expression is `not_writable_place`.
6. **Exclusivity.** One call cannot pass the same place twice as writable, or as writable and
   readable at once (`exclusive_access`). Two different `var` fields of the same local struct are
   different places.
7. **Value semantics.** Every assignment, argument, and capture copies the value. Storage types
   use copy-on-write. There are no references to a local outside a writable-place call.
8. **Function types.** The writable mode is part of the parameter in the type, next to its label.
   A function with a `var` parameter does not convert to one without it, or the reverse.
9. **Holes.** `&$` is a hole in a writable slot. A plain `$` there is `missing_ampersand`.
10. **Pipelines.** `|>` passes values only. Inserting into, or writing `$$` in, a writable slot is
    `pipeline_var_slot`.
11. **Captures.** Escaping lambdas cannot capture `var` parameters (`var_capture_escapes`). Lambdas
    called in place can.
12. **Narrowing.** A `&` use ends the narrowing facts about that place
    ([03](03-type-tests-and-unions.md)).

## Repo notes

- The task gives `swap<T>(var _ a: T, var _ b: T)` but also the rule `label var name: Type`. Those
  disagree for positional parameters. This file follows the rule: `_ var a`. If `var _ a` is
  preferred, the rule becomes "`var` first, then the label".
- `docs/bindings.md` §9 leaves "deep mutation and reference passing" and "escaping closures" open.
  This file decides both; the docs PR updates that list.
- `docs/reference/syntax/struct.md` already says a `var` field is assigned through a writable
  place such as a local `var`. This batch extends the list of writable places.
- `docs/reference/syntax/parameter.md` has three parameter forms. A fourth column, the writable
  mode, is added to its table.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `var self` may assign `var` fields; only on a writable place; fix-it on `let` | Decided |
| 2 | Swift-style value semantics and exclusivity; copy-on-write storage | Decided |
| 3 | Parameters `label var name: Type`; mandatory `&` on a writable place | Decided |
| 4 | `&` on temporaries or `let`s errors; `swap(&a, &a)` errors | Decided |
| 5 | The mode is part of the function type | Decided |
| 6 | Not capturable by escaping lambdas | Decided |
| 7 | `|>` passes values only; a hole in a writable slot is `&$` | Decided |
| 8 | Positional form `_ var a`, following the `label var name` rule | Proposed |
| 9 | Disjoint `var` fields of one local struct are different places | Proposed |
| 10 | `Type::method(&value)` for a qualified `var self` call | Proposed |
| 11 | Diagnostic names in this file | Proposed |
