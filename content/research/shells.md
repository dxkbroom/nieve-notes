---
title: Shells in use: zshrs, fish, strykelang
summary: What the local shell setup relies on (zshrs as the login shell, fish functions with usage specs, stryke for text transforms) and what zshrs and strykelang offer as shell languages.
status: research
order: 70
updated: 2026-12-10
---

> **Source.** The local shell dotfiles (`dot-shell` at `c99e8d9`): `README.md`,
> `dot_shell/zshrs/README.md` and `docs/zshrs/*.md`, `dot_shell/fish/`, `docs/stryke/`,
> `docs/fish-argparse-vs-usage-spec.md`. The zshrs checkout at `cbaa1c6c` (Nov 29, 2026) and the
> strykelang checkout at `099249294` (Nov 14, 2026), both READMEs. `SHELL` is `/usr/local/bin/zshrs`.

## The setup today

- **zshrs is the login shell.** Its config is plain zsh files (`.zshenv`, `.zshrc`, `config/*.zsh`)
  with autoloaded `functions/`, `completions/` (`_command` compsys files), `widgets/` and `hooks/`.
  `mise activate zsh` runs at startup.
- **Specs beside functions.** `functions/usageex-*` each have a `.usage.kdl` next to them, parsed by
  the native `usage-zshrs` plugin through `ZSHRS_USAGE_PATH` (see [usage-spec](/notes/usage-spec#the-local-zshrs-plugin)).
- **fish is the interactive workhorse.** The larger tools are fish functions: `ship` (666 lines),
  `sync` (987), `pr` (884), `cdtag` (697), `cppath`, `yep`, `nah`, `diffa`, each with a hand-written
  `completions/*.fish` file. They shell out to `grit --json`, `gh` and `jq` heavily and offer
  `--json` output modes with structured errors (`sync.fish`: `__sync_fail` prints
  `{"error": …}` under `--json`).
- **Corpus comparing fish and usage.** `spec-grit`, `spec-herdr` and `spec-gh` are the same CLIs
  written as fish `argparse` dispatchers, fish completions and usage specs, tagged section by section.
- **stryke for text transforms.** `astfmt` pipes `zshrs --dump-ast` into
  `stryke --no-interop -g -p -e PROGRAM`. The house rules: `--no-interop`, `use strict`, `fn`,
  `val`/`var`, `p`, pipelines.
- **Editor tooling matters.** zshrs is used for `--fmt`, `--lsp` and syntax checks from `mise run lint`.

Patterns that repeat across these scripts and that a Nieve shell must make cheap:

1. Parse a CLI declaratively, with completion from the same source.
2. Run external tools with argv, capture JSON, decode it, branch on fields.
3. Offer a human mode and a `--json` mode with structured errors.
4. Walk git state through `grit` and `gh`, concurrently where possible.
5. Change the *calling* shell's state (`cd` in `cdtag`, `try` sourcing generated code).

## zshrs

"The first JIT-compiled Unix shell" (README). The parts that matter here:

- **zsh language on FuseVM.** A port of zsh's lexer and parser compiles to `fusevm::Op`; compiled
  chunks persist in rkyv under `~/.zshrs/`, so cached scripts and autoloads skip lex, parse and
  compile (README 0x03). The `_git` completer's cached 4.6 MB chunk decodes in 229 µs vs 318 ms to
  parse and compile.
- **No-fork builtins.** `$(cmd)` is captured in process; 48 coreutils (`cat`, `head`, `sort`, `wc`,
  …) are builtins; `**/*.rs` globbing descends in parallel (README 0x02).
- **Concurrency builtins.** `async`/`await` on a worker pool, `pmap`, `pgrep`, `peach`, `barrier`,
  `par_lines`, `par_walk` (README 0x04). `pmap` runs a fresh `zshrs --zsh -c` per item.
- **Job control and coprocesses** as in zsh: `&`, `jobs`, `fg`, `wait`, `coproc`.
- **Emulation fronts.** `--bash`, `--ksh`, `--sh`, `--dash`, … and `--fish`, which translates fish
  to zsh text (README 0x0A, "The fish drop-in").
- **Tooling.** `--fmt`, `--lsp`, `--dap`, `--dump-ast`, `--disasm`; native plugins through
  `znative` (in-process builtins, completion providers, shell variable access); a daemon for caches,
  jobs, file watches and cross-shell messaging (`docs/zshrs/daemon.md`).
- **AOP intercepts**: `intercept before git { … }`.
- **Embedding**: `zsh::run_program(src, stdin)` (README 0x0E).

The weakness for this use: values are still strings and arrays. Structured data goes through `jq`,
and argument parsing needs a native plugin.

## strykelang

A Perl 5 descendant with parallel primitives on rayon (README 0x00, 0x03). As a scripting shell:

- **Script runner ergonomics.** `stryke 'p 1 + 2'` (no `-e` needed), `-n`/`-p`/`-i`/`-a` line
  loops, `stryke --lint`, `--fmt`, `--disasm`, `lsp`, `repl` (emacs or vi mode,
  `~/.stryke/config.toml`), `completions zsh`, `build script.stk -o app`, `init`/`new` projects,
  warm starts from `~/.stryke/scripts.rkyv` (README 0x02).
- **Pipelines** with `|>`, streaming parallel stages over bounded channels, `pchannel` and `pselect`
  (Go-style select with timeout), `barrier`, `ppool`.
- **zsh glob qualifiers** in the language, backed by the zshrs glob engine.
- **PTY automation**: `pty_spawn`, `pty_expect`, `pty_send`.
- **Batteries**: HTTP server, structs, enums, a KV store, `--from-zsh` transpiling.
- Values are NaN-boxed and dynamically typed; strictness is opt-in (`use strict`, `--no-interop`).

## What a Nieve shell borrows and what it doesn't

| Borrow | From |
| --- | --- |
| Compile once, cache chunks keyed by content hash | zshrs, stryke (rkyv caches) |
| Builtins that avoid fork for common operations | zshrs |
| `\|>` pipelines over typed values | stryke, and Nieve already has `\|>` |
| Bounded-channel streaming stages, select with timeout | stryke, luastd |
| One spec drives parsing and completion | usage, the local corpus |
| `--fmt`, `--lsp`, `--lint` from the same binary | zshrs, stryke |
| Job control, `fg`/`bg`, PTYs | zsh, luastd `process-pty` |

| Leave out | Why |
| --- | --- |
| Word splitting and runtime re-parsing of strings into commands | Injection and quoting bugs; Nieve builds argv at compile time |
| A thousand-plus global builtins | Nieve uses modules and imports; completion stays useful |
| Emulating POSIX sh | zshrs already does it; Nieve runs those scripts as external programs |
| Untyped values by default | Nieve's checker is the point |

The design is in [Nieve as a shell language](/notes/shell-language).
