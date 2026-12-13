# Language features for the library batch

Evidence: `library-methods-scratch/blocked/src/blocked.nv` (each case rejected by `nieve check`
on the #157 head) and the probe packages. STATE.md names the feature set; this file places each
feature in the stack.

## 1. Trait default method bodies — `lib/01`

**Gap.** Trait items are signatures only. `trait Describe { function describe(self) -> String { "x" } }`
is a syntax error (`unexpected_input`).

**Need.** Collection / Iterator shared methods (`is_empty`, `map`, `filter`, `fold`, `any`,
`all`) live once on the trait with a default body that uses other trait methods. Storage types
override only when the default is wrong or slower.

**Acceptance.**

- A trait method with a body type-checks; an impl that omits it uses the default.
- An impl that overrides still type-checks against the trait signature.
- Examples: default `is_empty` on `Collection` as `equals(self.size(), 0)`.

## 2. Operations through trait / operation bounds — `lib/02`

**Gap.** `when T: nv::op::Ordered` does not make `less_than(a, b)` resolve; `when T: add` does
not make `add(a, b)` resolve. Probe `e02` `sum_of` fails with `unknown_method` / `no_match` on
`acc.add(item)` and free `add`.

**Need.** Generic library code (`max`, `min`, `sum`, ordered Tree helpers, `contains` via
`Equatable`) must call the bound's operations.

**Acceptance.**

- Scratch `max_of` / `sum_of` check clean.
- Concrete `Int` / `String` operation calls unchanged.
- Document whether the bound is the trait (`Ordered`) or the operation name (`add` /
  `equals`) — both appear in today's collections (`when T: equals` on `contains`). Prefer one
  story in the reference: operation bounds provide that operation; trait bounds provide the
  trait's methods (and any `#[op::provided_by]` link, as `equals` ↔ `Equatable`).

## 3. Associated effect forwarding — `lib/03`

**Gap.** `effect Next = I::Next;` is rejected. Without it, an adapter that calls
`self.inner.next()` either lies with `effect Next = ;` or hits `effect_exceeds_bound`.

**Need.** `MapIter` / filter / chain adapters, and any `Iterable` wrapper in the library. STATE
says "if needed": ship the language feature even if the first method PRs only use `for` loops on
concrete collections; adapters will need it soon after.

**Acceptance.**

- Forwarding impl type-checks; effects propagate to callers as `effects I::Next`.
- Wrong ceiling still reports `effect_exceeds_bound`.
- Probe `e05` / `e07` shapes become expressible without forcing `NonSuspending` on every
  adapter.

## 4. Enum variant as function value (`Option::Some`) — `lib/04`

**Gap.** Spot-check on #157:

```text
o.map(Option::Some)
→ no_match: variant `Some` requires a payload
→ effect_inference: cannot infer effect parameter `F`
```

**Need.** Treat payload variants as function values of type
`function(_ value: T) -> Option<T>` (and the same for `Result::Ok` / `Err`) when the expected
type is a matching function type. Lambdas that return `.Some(x)` under that expected type must
infer cleanly.

**Acceptance.**

- `option.map(Option::Some)` and `option.map({ x -> .Some(x) })` check.
- `result.map(Result::Ok)` analog where useful.
- Diagnostics stay clear when the variant needs labels or the arity does not match.

## 5. Rust-style field visibility — `lib/05`

**Gap.** Struct fields are effectively package-visible; there is no `pub` on fields. Strings
design wants `StringIndex` with a private byte offset. Opaque / invariant wrappers need the same.

**Decision.** `pub` and private only (Q3). Private means private to the declaring file. A
package-visible tier is not in this stack.

**Acceptance.**

- Cross-file access to a private field diagnoses.
- Same-file access works.
- `StringIndex` (and any new helper structs in the library) can hide representation.
- Memberwise init and derive templates only see fields they are allowed to see (document the
  rule).

## 6. Integer overflow traps + `wrapping_*` / `checked_*` — `lib/06`

**Decision (Q7).** Overflow traps by default (defect). Explicit wrapping and checked operations
for the other behaviors. Interpreter lands here; VM chunk lowering mirrors in `vm/04`.

**Also from blocked.** Numeric operations exist only for `Int64`. Library methods over `Float`,
`UInt`, `Byte`, and sized ints need at least equality / order / arithmetic for the widths the
collections and string parsers touch.

**Proposed surface (names are operations or inherent methods; prefer `nv::op` for the verbs):**

| Behavior | Shape |
| :--- | :--- |
| Default `add` / `subtract` / `multiply` | traps on overflow (defect) |
| `wrapping_add` / `wrapping_subtract` / `wrapping_multiply` | wrap |
| `checked_add` / … | `Option` (Q2) |
| Division by zero | keep today's defect / error story; document |

**Acceptance.**

- Overflowing `add` on `Int` is a defect in the interpreter tests.
- `checked_add` returns `.None` on overflow; `wrapping_add` wraps.
- `Float` / `UInt` / `Byte` gain the ops the inventory requires (at least `equals`, and
  arithmetic where meaningful).
- Cross-link `vm/04` so FuseVM emits the same checks (D5).

## 7. `add_assign` and boolean toggle — `lib/07`

**Design.** No symbolic `+=`. STATE's "`+=` … as methods" means named mutating updates.

```nieve
impl Int64 {
    function add_assign(var self, _ amount: Int64) -> Unit { self = add(self, amount); }
}
impl Bool {
    function toggle(var self) -> Unit { self = not(self); }
}
```

Also consider `subtract_assign`, `multiply_assign`, and `concat_assign` on `StringBuilder`
(append path already exists). Writable-place rules from control-flow `09-mutation` apply.

**Acceptance.**

- Only callable on writable places; `immutable_receiver` otherwise.
- Docs update `operations.md` / mutation reference: compound updates are methods.

## 8. Standing: `pub` on inherent methods

Not a PR. Every new method in `lib/08…` is `pub`. Audit existing non-`pub` helpers in `nv` only
when a method PR touches that file.

## Explicitly not in this stack

| Item | Reason |
| :--- | :--- |
| Symbolic `+`, `==`, `[]` | Permanent design (operations.md §1) |
| Statement-`if` without semicolon | Syntax cleanup; unrelated |
| User packages adding inherent methods to `String` | Ownership rule stays |
| Bodyless user functions without hooks | Ownership / host rule stays |
