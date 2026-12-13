# 01. Literals and escapes

Part of the [strings proposal](00-overview.md). Next: [02 interpolation](02-interpolation.md).

Status words: **Current** is on `main` today. **Decided** is confirmed for this batch. **Proposed**
is a pick this document makes inside a decided direction. Everything here ships in this batch.

## Examples

### Every literal form

```nieve
const GREETING = "hello";
const QUOTED = "She said \"ready\".\n";
const SNOWFLAKE = "\u{2744}";

const LETTER = 'a';
const QUOTE = '\'';
const TAB = '\t';

const WINDOWS_PATH = r"C:\temp\new";
const PATTERN = r#"say "hi" \d+"#;

const ELF_MAGIC = b"\x7fELF";
const FIRST_BYTE = b'A';
const ESCAPES_STAY = br#"\x00"#;

const POEM = """
    Roses are red,
      violets are blue.
    """;
```

- The first three constants are **Current**. Everything else in this block is **Proposed** syntax.
  `ESCAPES_STAY` is four bytes: a backslash, `x`, and two zeros.
- `'a'` is a `Char`. `b'A'` is a `Byte`. `b"..."` is `Bytes`. All other forms are `String`.
- `POEM` is `"Roses are red,\n  violets are blue."`. The closing `"""` sits at four spaces, so four
  spaces come off every line, and the newlines next to the delimiters are not part of the value.

### The forms side by side

| Form | Type | Escapes | `\(` interpolation | Spans lines |
| :--- | :--- | :--- | :--- | :--- |
| `"text"` | `String` | string list | yes | no |
| `"""` ... `"""` | `String` | string list and `\` at line end | yes | yes |
| `r"text"`, `r#"text"#` | `String` | none | no | no |
| `r"""` ... `"""`, `r#"""` ... `"""#` | `String` | none | no | yes |
| `'c'` | `Char` | char list | no | no |
| `b"text"` | `Bytes` | byte list | no | no |
| `br"text"`, `br#"text"#` | `Bytes` | none | no | no |
| `b'c'` | `Byte` | byte list | no | no |

One delimiter is one line and three delimiters are many lines, in every family.

### Escape lists

| Escape | String | Char | Bytes, `Byte` |
| :--- | :--- | :--- | :--- |
| `\\` | yes | yes | yes |
| `\n` `\r` `\t` `\0` | yes | yes | yes |
| `\"` | yes | **no** | yes |
| `\'` | **no** | yes | yes |
| `\u{...}`, one to six hex digits | yes | yes | **no** |
| `\xHH`, exactly two hex digits | **no** | **no** | yes |
| `\(` | starts interpolation | **no** | **no** |
| `\` then a line break | multiline only | **no** | **no** |

A literal escapes only its own delimiter. Write `'"'` and `"'"` with no escape. Any other
backslash sequence is an error, as it is on `main` today.

### Errors and fixes

```nieve
const BAD_ESCAPE = "a\qb";          // nv::syntax::string_escape
const BAD_QUOTE = 'it\"s';          // nv::syntax::string_escape: "\"" needs no escape in a char
const TWO = 'ab';                   // nv::syntax::char_literal_length
const EMPTY = '';                   // nv::syntax::char_literal_length
const SURROGATE = "\u{d800}";       // nv::syntax::string_escape
const NON_ASCII = b"caf\u{e9}";     // nv::syntax::byte_literal_escape
const WIDE = b"café";               // nv::syntax::byte_literal_non_ascii
```

### No implicit coercion

```nieve
function conversions() -> Unit {
    let a: Char = "a";                // nv::semantic::binding_type: expected Char, found String
    let b: String = 'a';              // nv::semantic::binding_type
    let c: Bytes = "abc";             // nv::semantic::binding_type
    let d: Markdown = "**ready**";    // nv::semantic::binding_type
    let e: Byte = 65;                 // nv::semantic::binding_type: Int is not Byte
}
```

Each error offers a fix that rewrites the right-hand side: `'a'`, `"\(c)"`, `b"abc"`,
`Markdown "**ready**"`, `#:Byte(65)`. No literal form ever converts to another type on its own. A
literal's type depends on its spelling only, never on the annotation next to it.

## Rules

### What is Current

1. **Current.** Only `"..."` exists. It is a single token that cannot contain a raw line break
   (`crates/tree-sitter-nieve/grammar.js`, `string`). The lexer takes any `\` plus one character;
   the analyzer then decodes the text and reports `nv::syntax::string_escape` for anything outside
   `\"` `\\` `\n` `\r` `\t` `\0` `\u{...}` (`crates/nieve_analysis/src/semantic/literals.rs`,
   `decode_string`). A surrogate or out-of-range `\u{...}` is the same error.
2. **Current.** `\(` is today an invalid escape. Making it interpolation therefore breaks no valid
   program.
3. **Current.** `decode_text(source)` is the one decoder. Literal bodies, the default `String`
   literal, and `md` all call it; the evaluator reports `nv::eval::malformed_text` when decoding
   fails.

### The new lexical forms

4. **Decided.** The strict escape list stays: unknown escapes are errors, never passed through.
5. **Proposed.** The lexer treats a prefix as a literal prefix only when it touches the opening
   quote. `r"x"`, `b"x"`, `br"x"`, `b'x'` are literals. `r "x"` is a type-prefixed text whose type
   is named `r`, as today. A type or function named `r`, `b` or `br` followed directly by a quote
   must add a space. There is no other prefix; `rb` is not accepted.
6. **Proposed.** Raw strings take zero or more `#` before the quote and the same count after the
   closing quote. The literal ends at the first `"` followed by that many `#`. No escapes and no
   interpolation are processed. `\` is an ordinary character.
7. **Proposed.** `'c'` holds exactly one Unicode scalar value, either written directly or as one
   escape from the char column. `''` and `'ab'` are `nv::syntax::char_literal_length`. A combining
   sequence such as `'e\u{301}'` is two scalars and is the same error; use
   `Grapheme "e\u{301}"` ([04](04-text-types.md#char-and-grapheme)).
8. **Proposed.** `b'c'` is a `Byte` from one ASCII character or one byte escape.
   `b"..."` and `br"..."` accept only ASCII characters outside escapes. A non-ASCII character is
   `nv::syntax::byte_literal_non_ascii`, and `\u{...}` is `nv::syntax::byte_literal_escape`. To get
   the UTF-8 bytes of text, write `"café".bytes()`, which is evaluable at compile time
   ([07](07-comptime-and-evaluation.md)).
9. **Proposed.** `\xHH` in a byte literal is exactly two hex digits and any value from `00` to `ff`.
   `\x` in a string or char is an invalid escape, since a lone byte above `7f` is not a character.
10. **Proposed.** `\0` is exactly NUL. A digit after it is an ordinary character, so `"\01"` is NUL
    followed by `1`.

### Multiline strings

11. **Proposed.** The opening `"""` ends its line: only a line break may follow it
    (`nv::syntax::multiline_open`). A comment may not follow it either.
12. **Proposed.** The closing `"""` is the first unescaped three-quote sequence. Only whitespace may
    precede it on its line (`nv::syntax::multiline_close`). That whitespace is the **margin**.
13. **Proposed.** Every content line must begin with the margin, character for character, and the
    margin is removed. A line that does not is `nv::syntax::string_indent`, reported on that
    line's leading whitespace. Mixing a tab where the margin has a space is the same error, because
    the comparison is textual. A blank line, with or without whitespace, is exempt and becomes an
    empty line.
14. **Proposed.** The line break after the opening delimiter and the one before the closing line are
    not content. To end the value with a newline, leave one empty line before the closing
    delimiter.
15. **Proposed.** Line breaks in the value are always `\n`. CRLF and CR in the source become `\n`,
    so the value does not depend on how a file was checked out. This is also true of the line breaks
    inside a raw multiline string.
16. **Proposed.** `\` immediately before a line break joins the next line to the current one with no
    line break between them. The margin is still removed from the next line. Whitespace after the
    `\` and before the line break is `nv::syntax::string_escape`, so a trailing space cannot
    silently change the value.
17. **Proposed.** A single `"` or `""` inside the text needs no escape. To write three in a row,
    escape one: `\"""`.
18. **Proposed.** Source inside `\(...)` may span lines freely ([02](02-interpolation.md)). The
    margin rules apply to the text parts only.
19. **Proposed.** Raw multiline strings apply rules 11 to 15 and process no escapes, so they have no
    line continuation and no `\"""`. Use more `#` marks to contain a three-quote sequence.

### Source hygiene

20. **Proposed.** A string, char or byte literal may not contain a raw NUL, a raw control character
    other than tab, or a raw bidirectional control (U+202A to U+202E, U+2066 to U+2069). They are
    `nv::syntax::string_control_character` and `nv::syntax::string_bidi_control`, each with a fix
    that rewrites the character as `\u{...}` (or `\xHH` in bytes). This closes the "trojan source"
    hole where a literal looks different from what it contains. Raw strings follow the same rule,
    because they have no escape to fall back on; there the fix is to build the value with
    `"\u{202e}"` and concatenation.
21. **Proposed.** A string, char or byte literal with no closing delimiter on its line is
    `nv::syntax::unterminated_string`. The parser recovers at the end of that line so one missing
    quote does not swallow the file. An unterminated multiline literal runs to the end of the file
    and reports at its opening delimiter.

### How the literal types are produced

22. **Proposed.** The source category for `'c'` is a new `nv::lang::literals::CharLiteral`, and for
    byte strings `BytesLiteral`, next to `TextLiteral`. They are lang items and opaque. Their
    decoders are intrinsics in the same family as `decode_text`. The default callables are declared
    in nv, not wired into the checker.

```nieve
#[compiler::lang("char_literal")]
pub type CharLiteral;

#[compiler::lang("bytes_literal")]
pub type BytesLiteral;

#[compiler::intrinsic("literal.decode_char")]
pub function decode_char(_ source: CharLiteral) -> Char;

#[compiler::intrinsic("literal.decode_bytes")]
pub function decode_bytes(_ source: BytesLiteral) -> Bytes;

// nv::text
#[compiler::lang("default_char_literal")]
pub literal Char(_ source: nv::lang::literals::CharLiteral) -> Char {
    nv::lang::literals::decode_char(source)
}

#[compiler::lang("default_bytes_literal")]
pub literal Bytes(_ source: nv::lang::literals::BytesLiteral) -> Bytes {
    nv::lang::literals::decode_bytes(source)
}
```

23. **Proposed.** `decode_text` handles every string form (plain, multiline, raw). A literal body
    never learns which form was written, so `Regex r"\d+"` and `Regex "\\d+"` reach the body as the
    same text. Diagnostics from a literal body point into the source through an escape map the
    checker keeps per literal ([03](03-typed-interpolated-literals.md#segment-validation)).
24. **Proposed.** The type prefix of `typed_text` accepts the string forms, which pass a
    `TextLiteral`, and the byte forms `b"..."` and `br"..."`, which pass a `BytesLiteral`. It does
    not accept `'c'`. A char reaches a callable through `#:name('c')`. A prefixed multiline or raw
    string works the same way as a plain one:

```nieve
const ELF = Digest b"\x7fELF";
const PATTERN = Regex r#"^\d{3}-\d{4}$"#;
const BANNER = Markdown """
    # Release
    **Ready**
    """;
```

### Parsing

25. **Proposed.** The `string` token in the tree-sitter grammar stops being one regular expression.
    Interpolation nests arbitrary expressions inside a literal, and raw strings need a counted
    delimiter, so the lexer gains an external scanner that emits `string_start`, `string_content`,
    `escape_sequence`, `interpolation_start`, `string_end`, plus the raw, byte and char variants.
    The scanner keeps a stack of open literals (kind, hash count, margin, paren depth) in its
    serialized state, so incremental reparsing resumes inside a literal. Highlighting and the site
    highlighter consume the same node names.
26. **Proposed.** Margin removal, escape decoding and CRLF normalization live in one shared module,
    `semantic::literals`, and nowhere else. The checker, the evaluator and `decode_text` all call
    it. There is one decoder per literal kind, each linear in the literal's length.

## Repo notes

- `docs/reference/syntax/string.md` describes only `"..."` and lists the escapes as in rule 1. It is
  extended by the docs PR ([00](00-overview.md#pr-stack)).
- `docs/typed_literals.md` §4 asks that `TextLiteral` preserve source locations across "escapes,
  multiline indentation and decoding", and §9 lists "composite and interpolated literals" as open.
  Rules 12 to 16 and 23 are the multiline and escape part; [03](03-typed-interpolated-literals.md)
  closes the interpolated part.
- The grammar's `typed_text` is `type_name string`. It is extended to the byte forms and keeps its
  precedence over a call, so `Markdown "x"` still parses as one expression.
- `crates/nieve_analysis/src/code.rs` lists `string_escape` as a syntax code; the new syntax codes
  in this file join it, each declared in `nv::lang::diagnostics::syntax` with `#[diagnostic::level]`
  like the existing four.
- Checked at `017ce1d`: `r"x"` and `b"x"` already parse, as type-prefixed text with the unknown
  types `r` and `b` (`nv::semantic::unknown_type`). `'a'` and `"""x"""` are
  `nv::syntax::unexpected_input`. Rule 5 therefore changes the meaning of two spellings that are
  errors today.

## Decisions log

| # | Decision | Status |
| :--- | :--- | :--- |
| 1 | The strict escape list; unknown escapes are errors | Decided |
| 2 | No implicit coercion between literal types | Decided |
| 3 | Type-prefixed text selects its callable by result type | Decided |
| 4 | Each literal escapes only its own delimiter; `\xHH` in bytes only | Proposed |
| 5 | Glued prefixes `r`, `b`, `br`; no `rb` | Proposed |
| 6 | Raw strings with counted `#`; no escapes, no interpolation | Proposed |
| 7 | `'c'` is one scalar value; `b'c'` is a `Byte`; `b"..."` is ASCII plus `\xHH` | Proposed |
| 8 | Multiline margin from the closing delimiter, textual comparison, strict | Proposed |
| 9 | Multiline line breaks normalize to `\n`; `\` at line end joins lines | Proposed |
| 10 | Raw control and bidi characters in literals are errors | Proposed |
| 11 | `CharLiteral` and `BytesLiteral` source types; default callables declared in nv | Proposed |
| 12 | Prefixed text accepts string and byte forms, not chars | Proposed |
| 13 | External scanner for strings; one shared decoder | Proposed |
