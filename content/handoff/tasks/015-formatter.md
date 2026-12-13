status: in-progress
lane: tools
next: stop

# 015 Tools lane: the formatter (`fmt/01` to `fmt/03`)

## Goal
`nieve fmt`: a CST printer with comment attachment and idempotence tests, covering declarations,
then expressions.

## Context
- Base: `origin/main` after strings. Design: [Formatter](http://localhost:4317/notes/formatter) and its
  implementation stack; decision D23. The formatter must handle string interpolation nodes from the
  strings stack. Config: `format` in `nieve.jsonc` (`nieve_config` is on `main`).

## Scope
`fmt/01-printer` (`nieve_fmt` crate, document IR and printer, comment attachment, `--check`, idempotence
tests), `fmt/02-declarations`, `fmt/03-expressions`.

## Out of scope
- `fmt/04-config-lsp` and `fmt/05-corpus` (next task).

## Checks
- The merge gate (`cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test --workspace`); `mise run nvim:test` and the site highlighter build when the grammar or
  queries change; `rumdl check` on changed Markdown; `mise run render` if usage or man output changes;
  the 8,000-function benchmark when a PR touches the checker or resolver (within 3 percent).

## Done when
- Three drafts stacked, gate green, `reports/015-formatter.md`.

## Review notes

Dec 10 (planner): the strings stack is on `main` (`716afc6`). Start from `origin/main`. Status flipped from blocked to ready.
Still start only after task 010 (same lane) is reported. The formatter must handle `\(..)` holes, raw and multiline strings, char and byte literals, as they are on `main`.
