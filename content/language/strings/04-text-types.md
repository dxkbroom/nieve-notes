# 04. Text types

Part of the [strings proposal](00-overview.md). Previous:
[03 typed interpolated literals](03-typed-interpolated-literals.md). Next:
[05 Text and Display](05-text-and-display.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.

## Examples

### The family

```nieve
function tour(_ word: String) -> Unit {
    let size = word.byte_count();                 // bytes of UTF-8
    let letters = word.char_count();              // Unicode scalar values
    let perceived = word.grapheme_count();        // what a reader counts

    for letter in word.chars() {
        let code: UInt32 = letter.scalar();
    }

    for cluster in word.graphemes() {
        let text: String = cluster.string();
    }

    for byte in word.bytes() {
        let value: Byte = byte;
    }
}
```

For `"cafe\u{301}"` the three counts are 6, 5 and 4: six bytes, five scalar values (the accent is
its own), four graphemes.

### Why there is no `for c in word`

```nieve
function broken(_ word: String) -> Unit {
    for c in word { }       // nv::semantic::not_iterable: String has no single iteration
                            // help: use .chars(), .graphemes() or .bytes()
}
```

A string can be read as bytes, scalar values or graphemes, and each answer differs. `String` does
not choose one. The error offers three fixes.

### Slicing without integer indexes

```nieve
function extension(_ name: String) -> Option<String> {
    match name.find(".") {
        .Some(dot) -> name.slice(from: dot, to: name.end_index()),
        .None -> .None,
    }
}
```

- `find` returns a `StringIndex`, an opaque byte offset that always lands on a scalar boundary.
- `slice(from:to:)` returns `Option<String>`. It is `.None` if the indexes are out of order or came
  from a different string that puts them inside a scalar. This is the `get(at:)` rule that lists
  use.
- There is no `name[3]` and no `name[1:4]`. Nieve has no index or slice syntax, and `[:]` stays the
  empty entry list of [collections](../control-flow/08-collections.md). Nothing in this batch
  needs spread (`...`) either; the syntax is not used.

### Chars, graphemes, bytes

```nieve
#![scope::import(nv::op, members: [equals])]

const A = 'a';
const E_ACUTE = Grapheme "e\u{301}";
const MAGIC = b"\x7fELF";
const ALSO_MAGIC = #:hex("7f 45 4c 46");

function checks(_ data: Bytes) -> Result<String, Utf8Error> {
    if equals(data, MAGIC) {
        .Ok("elf")
    } else {
        data.decode_utf8()
    }
}
```

- `Grapheme "e\u{301}"` is a type-prefixed literal. Its declared callable throws unless the text is
  exactly one grapheme cluster.
- `#:hex(...)` is a `literal` named `hex` that returns `Bytes`; spaces between byte pairs are
  allowed.
- `decode_utf8` returns `Result<String, Utf8Error>`; invalid input is a `Utf8Error`. `Bytes` and `String` never convert silently.

### Building text

```nieve
function render(_ rows: List<String>) -> String {
    var out = StringBuilder::new(capacity: 256);
    for row in rows {
        out.append(row);
        out.append("\n");
    }
    out.build()
}
```

An interpolated literal uses the same builder ([02](02-interpolation.md#lowering)).

## The types

| Type | Is | Literal | Notes |
| :--- | :--- | :--- | :--- |
| `String` | immutable UTF-8 text | `"x"` and its forms | **Current** primitive |
| `Char` | one Unicode scalar value | `'x'` | not a surrogate; four bytes |
| `Grapheme` | one extended grapheme cluster (UAX #29) | `Grapheme "x"` | a `String` with one cluster |
| `Bytes` | immutable byte sequence | `b"x"` | not text; no UTF-8 promise |
| `Byte` | `UInt8` | `b'x'`, `#:Byte(n)` | **Current** alias in `nv::num` |
| `Markdown` | Markdown source | `Markdown "x"`, `#:md("x")` | **Current** struct |
| `StringBuilder` | growable UTF-8 buffer | none | **Current** struct, changes shape |

## Rules

### String

1. **Decided.** `StringView` and `Buffer` are dropped. There is one text storage type, `String`.
2. **Proposed.** `String` holds valid UTF-8 and nothing else; there is no way to build an invalid
   one. `byte_count` is O(1). `char_count` and `grapheme_count` are O(n).
3. **Proposed.** `equals`, `hash` and `less_than` compare scalar values in order, which is also
   UTF-8 byte order. They do not normalize and use no locale, so the same text compares the same
   on every host. `"e\u{301}"` and `"\u{e9}"` are different values. Use
   `normalize(.Nfc)` when canonical equivalence is wanted. The same rule holds for `Grapheme`,
   `Char` and `Markdown`. The current `Equatable`, `Hashable` and `Ordered` impls on `String`
   already behave this way.
4. **Proposed.** `String` is not iterable. `chars()`, `graphemes()` and `bytes()` are the three
   views, each a lazily evaluated `Iterable`. The error is the existing `not_iterable` with fixes.
5. **Proposed.** The method surface, each an intrinsic of `nv::text`:

```nieve
impl String {
    function byte_count(self) -> Int;
    function char_count(self) -> Int;
    function grapheme_count(self) -> Int;
    function is_empty(self) -> Bool;

    function chars(self) -> Chars;
    function graphemes(self) -> Graphemes;
    function bytes(self) -> Bytes;

    function contains(_ needle: String) -> Bool;
    function starts_with(_ prefix: String) -> Bool;
    function ends_with(_ suffix: String) -> Bool;
    function find(_ needle: String) -> Option<StringIndex>;

    function start_index(self) -> StringIndex;
    function end_index(self) -> StringIndex;
    function slice(self, from start: StringIndex, to end: StringIndex) -> Option<String>;

    function split(self, by separator: String) -> Vec<String>;
    function lines(self) -> Vec<String>;
    function trim(self) -> String;

    function upper(self) -> String;
    function lower(self) -> String;
    function normalize(self, _ form: NormalForm) -> String;
}

pub enum NormalForm {
    Nfc,
    Nfd,
    Nfkc,
    Nfkd,
}
```

6. **Proposed.** `upper` and `lower` use the Unicode default case mapping with no locale, and may
   change the length (`"stra\u{df}e".upper()` is `"STRASSE"`). `lines` splits on `\n` and `\r\n` and
   drops one trailing empty line. `trim` removes Unicode White_Space at both ends. All are
   evaluable at compile time ([07](07-comptime-and-evaluation.md)).
7. **Proposed.** `StringIndex` is a struct with one private field, a byte offset. It is produced
   only by the string methods above, so a valid index never splits a scalar. Using one on another
   string is checked at the call, not trusted.

### Char and Grapheme

8. **Proposed.** `Char` methods: `scalar() -> UInt32`, `Char::from_scalar(_ value: UInt32) ->
   Option<Char>`, `utf8_length() -> Int`, `is_ascii()`, `is_alphabetic()`, `is_numeric()`,
   `is_whitespace()`, `digit_value(radix: Int = 10) -> Option<Int>`, and `upper()` and `lower()`
   returning `String` (a mapping can produce several scalars). `Char` implements `Equatable`,
   `Hashable` and `Ordered` by scalar value, plus `Display` and `Debug`.
9. **Proposed.** `Grapheme` is a struct with one private `String` and the invariant of exactly one
   cluster. `Grapheme::of(_ text: String) -> Option<Grapheme>` and the declared literal below are
   the only constructors, so the invariant holds everywhere. Methods: `string()` and
   `scalars() -> Vec<Char>`. It implements `Equatable`, `Hashable`, `Ordered`, `Display`, `Debug`.

```nieve
pub literal Grapheme(_ source: nv::lang::literals::TextLiteral) -> Grapheme
    throws nv::lang::literals::LiteralError
{
    let text = nv::lang::literals::decode_text(source);
    match Grapheme::of(text) {
        .Some(cluster) -> cluster,
        .None -> throw(nv::lang::literals::LiteralError::Malformed("expected exactly one grapheme")),
    }
}
```

10. **Proposed.** The grapheme rules follow Unicode extended grapheme clusters at the Unicode
    version the bundled package declares. A new Unicode version is a release note, because
    segmentation can change.

### Bytes and Byte

11. **Proposed.** `Bytes` is immutable and compact (one byte each). It implements `Collection<Byte>`
    and `List<Byte>` so `for byte in data` and `data.get(at: 0)` work, plus `Equatable`, `Hashable`
    and `Ordered` (lexicographic), `Debug`, `concat`, and `FromElements` with `Element = Byte`. It
    has `Bytes::from(_ values: Vec<Byte>)`, `slice(from: Int, to: Int) -> Option<Bytes>` and
    `decode_utf8() -> Result<String, Utf8Error>`. `String.bytes()` returns the UTF-8 encoding.
12. **Proposed.** `Bytes` is not `Display`, because no single text form is correct. Its `Debug` form
    is the byte-string literal that rebuilds it (`b"\x7fELF"`). `Vec<Byte>` is the mutable sibling.
    There is no `BytesBuilder`.
13. **Proposed.** Element literals default to `Int`, so `Bytes [0x7f]` is an element-type error
    today. The two ways to write bytes are `b"..."` for ASCII and escapes, and declared literals
    such as `hex` and `base64` for everything else:

```nieve
pub literal hex(_ source: nv::lang::literals::TextLiteral) -> Bytes
    throws nv::lang::literals::LiteralError
{
    match bytes_from_hex(nv::lang::literals::decode_text(source)) {
        .Some(data) -> data,
        .None -> throw(nv::lang::literals::LiteralError::Malformed("not hexadecimal byte pairs")),
    }
}
```

### Markdown

14. **Decided.** `Markdown` is a real type and `md` is its alias literal (`#:md("...")`). It stays a
    struct with a public `source: String`.
15. **Proposed.** `Markdown` implements `Equatable`, `Hashable`, `Ordered`, `Display` (the source)
    and `Debug` (`Markdown "..."`), and is a `FromInterpolation` target that escapes `String` values
    and writes `Markdown` values raw ([03](03-typed-interpolated-literals.md)).
    `Markdown::plain(_ text: String) -> Markdown` escapes a string for the same purpose outside a
    literal.
16. **Proposed.** There is no `concat` for `Markdown` and no implicit conversion in either
    direction. Joining two fragments can change their structure, and interpolation is the way to
    join them on purpose: `Markdown "\(intro)\n\n\(body)"`.

### StringBuilder

17. **Decided.** `StringBuilder` is a real type.
18. **Proposed.** It becomes an opaque primitive, so it can be one contiguous UTF-8 buffer. The
    current struct holds a `Vec<String>` of parts, which costs one allocation per part and a join
    at the end. The new type has:

```nieve
#[compiler::primitive("string_builder")]
pub type StringBuilder;

impl StringBuilder {
    function new(capacity: Int = 0) -> StringBuilder;
    function append(var self, _ text: String) -> Unit;
    function append_char(var self, _ char: Char) -> Unit;
    function byte_count(self) -> Int;
    function is_empty(self) -> Bool;
    function clear(var self) -> Unit;
    function build(self) -> String;
}
```

19. **Proposed.** `build` returns a `String` that shares the buffer. A later write to the builder
    copies first, so the earlier string never changes. This is the copy-on-write rule that
    collection storage already uses (`docs/reference/syntax/mutation.md`). When the builder is not
    used again, as in an interpolated literal, `build` moves the buffer and copies nothing.
20. **Proposed.** The evaluator represents a builder as the string built so far, so `append` in a
    constant is a bounded concatenation ([07](07-comptime-and-evaluation.md)).

### Text and the prelude

21. **Proposed.** The struct `Text { value: String }` is removed. It has no impls, no prelude
    export, and one reference in `construction_tests.rs`. See [05](05-text-and-display.md).
22. **Proposed.** The prelude exports `String`, `Char`, `Grapheme` and `Bytes` from `nv::text`, and
    `Display`, `Debug` and `debug` from the same module ([06](06-display-and-debug.md)). `Markdown`,
    `StringBuilder` and the other helpers are imported when needed, as `Markdown` is today
    (`nv::text::Markdown` in `examples/semantics/valid/text_interpreters.nv`). A user declaration
    that shadows one of these names gets the existing `shadows_prelude` warning.

## Repo notes

- `crates/nieve_core_lib/nv/src/text.nv` has no methods for `String`, `Markdown` or `StringBuilder`
  today, and nothing in `examples/` converts an `Int` to text. The only text operations are
  `equals`, `concat`, `hash`, `less_than` and the literals.
- `docs/reference/syntax/string.md` ends by saying `StringBuilder` "holds a `Vec<String>` of parts",
  and `examples/semantics/valid/text_interpreters.nv` builds one with
  `StringBuilder(parts: ["release"])`. Rule 18 changes both; the docs PR updates them.
- `Byte` and `UInt` aliases exist in `num.nv` (`pub type Byte = UInt8;`), and `#:Byte(0xff)` is the
  documented spelling in `docs/reference/syntax/numeric.md`.
- `Hashable` on `main` is `hash(self) -> UInt` with `op::combine_hash`. Every impl in this file uses
  that signature.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | `StringView` and `Buffer` are dropped | Decided |
| 2 | `Markdown` is a real type with the `md` alias | Decided |
| 3 | `StringBuilder` is a real type | Decided |
| 4 | `Char`, `Grapheme`, `Bytes` added; `Byte` stays the `UInt8` alias | Proposed |
| 5 | Comparison by scalar value; no normalization or locale | Proposed |
| 6 | `String` is not iterable; three explicit views | Proposed |
| 7 | No integer indexing; `StringIndex` and `slice` return `Option` | Proposed |
| 8 | `Grapheme` has exactly one cluster, built through a declared literal | Proposed |
| 9 | `Bytes` is not `Display`; declared `hex` literal; no `BytesBuilder` | Proposed |
| 10 | No `concat` or implicit conversion for `Markdown` | Proposed |
| 11 | `StringBuilder` becomes an opaque contiguous buffer | Proposed |
| 12 | `Text` struct removed | Proposed |
| 13 | Prelude exports `String`, `Char`, `Grapheme`, `Bytes`, `Display`, `Debug`, `debug` | Proposed |
