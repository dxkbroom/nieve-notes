---
title: Formatter
summary: Proposal for nieve fmt. A trivia-preserving formatter over the tree-sitter tree with a Wadler-style document printer, a small set of options in nieve.jsonc, the default style with before and after examples, suppression, embedded literals, and how it fits lint, the LSP and the shell.
status: proposal
order: 70
updated: 2026-12-10
---

> **Status.** A proposal, pending review. Inspired by `biome_formatter` (format elements and a
> printer), Mago's `fmt`, oxfmt, `rustfmt` and `gofmt`'s "few options" stance. Configured in
> [nieve.jsonc](/notes/nieve-json).

## The short version

- **`nieve fmt` is its own command**, and formatting is never a lint: the formatter owns layout,
  lint rules own meaning (Biome's split).
- **Few options.** Width, indent, line endings, trailing commas and import ordering. Everything
  else is one house style, so Nieve code looks the same everywhere.
- **Built from the tree the editor already has**: the tree-sitter CST with comments, lowered to a
  document of groups, indents and soft line breaks, printed to a width.
- **Safe by construction**: idempotent, refuses files with syntax errors, never changes the
  token stream except whitespace, commas and import order (checked in tests by re-parsing).

## Commands

```text title=commands
nieve fmt                      # format the project (files from nieve.jsonc, .gitignore honored)
nieve fmt src/main.nv          # one file or folder
nieve fmt --check              # exit 1 if anything would change (CI)
nieve fmt --diff               # print a unified diff instead of writing
nieve fmt --stdin-filepath x.nv < x.nv   # for editors and pipes; options from x.nv's nieve.jsonc
```

- **LSP**: `textDocument/formatting` and `rangeFormatting` (formats the smallest enclosing
  declaration or statement list), so Neovim's `vim.lsp.buf.format()` and conform.nvim work.
- **Shell**: `nieve sh` formats a multi-line Nieve entry before storing it in history.
- **mise**: the repo's `fmt` task gains `nieve fmt` beside `cargo fmt`, `rumdl fmt` and
  `tombi format`, and `lint` gains `nieve fmt --check`.

## Options

```jsonc title=nieve.jsonc
{
  "format": {
    "enabled": true,
    "line_width": 100,
    "indent_width": 4,
    "indent_style": "space",
    "line_ending": "lf",
    "trailing_commas": "multiline",
    "import_order": "sorted",
    "doc_comments": { "wrap": true },
    "ignore": ["examples/syntax/invalid/**"]
  },
  "overrides": [
    { "include": ["examples/**"], "format": { "line_width": 80 } }
  ]
}
```

| Option | Values | Default | Notes |
| --- | --- | --- | --- |
| `line_width` | 40-320 | 100 | the repo's Markdown and Rust already use 100 |
| `indent_width` | 1-16 | 4 | |
| `indent_style` | `space`, `tab` | `space` | |
| `line_ending` | `lf`, `crlf`, `auto` | `lf` | |
| `trailing_commas` | `multiline`, `never` | `multiline` | in lists, arguments, parameters, fields, enum cases, match arms |
| `import_order` | `sorted`, `preserve` | `sorted` | `#![scope::import]` annotations sorted by module path, `nv::` first, then the package, then others |
| `doc_comments.wrap` | bool | true | rewraps `#:md("…")` docs and `//` comment paragraphs to the width |
| `ignore` | globs | `[]` | on top of `files.ignore` |

No options for brace style, spaces inside brackets, attribute placement or blank lines: those
are style, and style is fixed.

## The style

**Calls and signatures break one item per line, with a trailing comma, when they don't fit:**

```compare old=before.nv new=after.nv lang=nieve
pub function main(_ service: Service, environment: Environment = .Dev, dry_run: Bool = false, verbose: Int = 0) throws DeployError {
    Cmd "kubectl rollout restart deploy/\(service)".check();
}
=====
pub function main(
    _ service: Service,
    environment: Environment = .Dev,
    dry_run: Bool = false,
    verbose: Int = 0,
) throws DeployError {
    Cmd "kubectl rollout restart deploy/\(service)".check();
}
```

**Effect and requires clauses** stay on the signature line when they fit, otherwise each clause
starts its own line at the declaration's indent:

```nieve title=clauses.nv
pub function load_profile(_ id: Int) -> Profile
effects suspend throws DatabaseError
requires replica_database, logger {
    to_profile(find_user(id))
}
```

**Pipelines** break before `|>`, one stage per line, when the chain doesn't fit. **Method
chains** break before `.` when there are more than three calls and the chain doesn't fit.
**Trailing lambdas** keep `{` on the call line.

**Attributes**: one `#[..]` per line before declarations; a single short attribute on a field or
parameter stays inline (`#[cli::short("q")] quiet: Bool = false`) when it fits. Several attributes
in one `#[a, b]` are kept as written.

**Blank lines**: at most one inside blocks, exactly one between top-level declarations, none after
an opening brace.

**Collections**: `[a, b, c]` on one line when it fits; entries break one per line with a trailing
comma. Map literal colons get one space after.

**Strings and literals are never touched.** The formatter doesn't re-escape strings, change
`#:md(…)` delimiters or rewrite typed literals (`Cmd "…"`, `Sql "…"`). An embedded language
whose package provides a formatting service (`docs/tooling.md`'s `tooling/formatting.nv`) can
format the literal's contents; the formatter calls it and keeps the result only if the literal
still decodes to the same value.

## Suppression

- `#[fmt::skip]` on a declaration or statement keeps it as written. It is an ordinary attribute in
  a bundled `nv::lang::fmt` module, with targets like the lint attributes, so it completes and
  can't be misspelled.
- `#![fmt::skip]` on a module skips the file.
- `format.ignore` globs in `nieve.jsonc`.

## How it is built

1. **Input**: the tree-sitter CST (the same parse the LSP holds), with comments attached to the
   nearest node by position: leading, trailing, or dangling inside an empty block (Biome's comment
   placement rules).
2. **Lowering**: each node kind has a format function that emits a document: `text`, `space`,
   `soft_line` (a break or nothing), `line` (a break or a space), `hard_line`, `indent`, `group`
   (try flat, else break), `if_break` (for trailing commas).
3. **Printing**: a Wadler-style printer measures groups against `line_width` and decides breaks
   outside-in.
4. **Verification** (in tests, and with `--verify`): re-parse the output, compare the token
   streams ignoring whitespace and trailing commas, and format again to check idempotence.
5. **Crate**: `nieve_fmt`, depending on `nieve_syntax` only, so the shell and the LSP link it
   without the analyzer.

## Relation to lint

- No lint rule checks layout. `nieve lint` can report `nv::format::unformatted` only when
  `lint.check_format` is on, for teams that want one CI command; the fix is `nieve fmt`.
- Rules whose fix changes layout produce edits that the formatter then normalizes: `--write`
  runs `fmt` over the changed ranges after applying fixes.

## Implementation stack

| PR | Scope |
| --- | --- |
| `fmt/01-printer` | `nieve_fmt` crate: document IR and printer, comment attachment, `--check`, idempotence tests |
| `fmt/02-declarations` | functions, structs, enums, traits, impls, attributes, imports (sorted) |
| `fmt/03-expressions` | calls, lambdas, pipelines, chains, collections, match, if, loops |
| `fmt/04-config-lsp` | `format` options from `nieve.jsonc`, overrides, LSP formatting and range formatting |
| `fmt/05-corpus` | format `crates/nieve_core_lib/nv` and `examples/` in the repo; `fmt --check` in `mise run lint` |

