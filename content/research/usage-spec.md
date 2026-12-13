---
title: usage-spec
summary: How jdx's usage describes a CLI in KDL (commands, flags, args, completions, config, effects), how scripts and completion shims use it, and how the local zshrs plugin consumes it.
status: research
order: 60
updated: 2026-12-10
---

> **Source.** [usage.jdx.dev](https://usage.jdx.dev/spec/) read on Dec 10, 2026, the installed
> `usage 7.3.0` CLI (`usage --help`, `usage g completion --help`, `usage complete-word --help`), the
> local shell config's specs and `docs/fish-argparse-vs-usage-spec.md`, and its
> `dot_shell/zshrs/plugins/usage-zshrs` plugin.

## The model

"A Usage spec describes a CLI's commands, arguments, flags, help, completion, and configuration in
KDL" ([spec](https://usage.jdx.dev/spec/)). It is only data: the CLI generates artifacts from it,
and a Rust framework exports it from typed code. The shell config's comparison page sums it up:
fish `argparse` plus `complete` is imperative and the parser and completions "can disagree, and
nothing will tell you"; usage is declarative, and one file drives parsing, lint, completions for
five shells, Markdown docs and man pages.

```kdl title=deploy.usage.kdl
min_usage_version "7.0.0"
bin "usageex-deploy"
about "Exercise subcommands, inherited flags, choices, groups, and shared flagsets."

flagset "output" {
    flag "--json" global=#true help="Machine-readable output"
    flag "-q --quiet" global=#true help="Suppress progress"
}
use "output"

flag "-e --environment <environment>" global=#true default="dev" {
    choices "dev" "staging" "prod"
}

cmd "deploy" help="Deploy one service" {
    flag "--file <file>"
    flag "--url <url>"
    flag "--stdin"
    group "input" "--file" "--url" "--stdin" required=#true
    arg "<service>" { choices "api" "web" "worker" }
}
```

(From the local `dot_shell/zshrs/functions/usageex-deploy.usage.kdl`.)

## Nodes worth mapping

| Node | What it declares | Notable properties |
| --- | --- | --- |
| `bin`, `name`, `about`, `version`, `example` | identity and help | `long_about`, `about_md`, `usage` synopsis override |
| `cmd` | subcommand | `alias`, `hide`, `subcommand_required`, `default_subcommand` (root), `help_heading`, `effect` |
| `flag` | named option | `"-s --long <v>"`, `global`, `count`, `var` (repeat), `default`, `env`, `negate`, `required`, `required_if`, `required_unless`, `conflicts`, `overrides`, `choices`, `action="help"` |
| `arg` | positional | `<req>`, `[opt]`, `<x>...`, `var_min`/`var_max`, `delimiter`, `default`, `env`, `validate="int(value) >= 1"`, `double_dash`, `sigil`, `allow_negative_numbers` |
| `complete` | dynamic candidates | `run="cmd"` (with `descriptions=#true`), `type="file\|dir\|path:toml,yaml\|executable\|command\|command_args\|config_keys\|…"`, `delegate="git clone"` |
| `flagset` + `use`, `group` | sharing and constraints | groups may be `required`, also over positionals |
| `config` | settings with `file` (`findup`), `prop`, `cli`, `env` | precedence: flag > env > config file > default |
| `output`, `exit_code` | stdout formats and statuses | `framing="json"` |
| `clause` | repeated groups of arguments | |
| `mount` | splice another program's spec | |

**Command effects.** `cmd "uninstall" effect="destructive"` with `read`, `write` and `destructive`
levels; an `arg` or `flag` can raise the command's effect when supplied
([spec](https://usage.jdx.dev/spec/)). That is the same idea as Nieve's inferred effects, at the
CLI level.

**Completion fallback.** An arg with no completer falls back to `file` unless `choices` say
otherwise; names such as `<file>` and `<dir>` pick file or directory completion
([complete](https://usage.jdx.dev/spec/reference/complete)).

## How programs use a spec

- **Scripts.** `#!/usr/bin/env -S usage bash` plus `#USAGE ...` comment lines; every flag and arg
  arrives as a `usage_<name>` environment variable. `usage exec <interpreter>` does the same for any
  language with its own comment prefix (`//USAGE`) ([scripts](https://usage.jdx.dev/cli/scripts)).
- **Completions.** `usage generate completion <shell> <bin> (-f spec | --usage-cmd "bin --usage-spec")`
  writes a shim that, on every Tab, calls `usage complete-word --shell <sh> --cword N words…` and
  prints one candidate per line. `--cache-key` caches what `--usage-cmd` prints.
  "A CLI that prints its own spec" keeps completions from going stale
  ([completions](https://usage.jdx.dev/cli/completions)).
- **Self-describing binaries.** The Rust framework's binaries print their spec
  (`mycli __usage_spec__ | usage generate markdown -f -`, from `usage --help`) and get native
  completions with a mounted `Completion` command, no `usage` install needed.
- **Other outputs.** `usage generate` also emits docs, man pages, SDKs and parse tables;
  `usage explain` shows how a line binds; `usage lint`, `usage diff` and `usage mcp` serve a spec
  over the Model Context Protocol.

## The local zshrs plugin

`usage-zshrs` is a native zshrs plugin (a `cdylib` loaded with `zmodload -R`) that parses a
function's arguments from a spec and installs completions from the same spec
(`plugins/usage-zshrs/README.md`):

```zsh title=usageex-deploy
usage-zshrs parse usageex-deploy -- "$@" || return
(( ${usage_zshrs_help:-0} )) && return 0
print -r -- "environment=$usage_environment service=$usage_service"
```

It resolves `deploy.usage.kdl` by identity through `ZSHRS_USAGE_PATH`, projects booleans,
counts, repeated values (arrays) and clause values (one associative array with compound keys), and
names the selected command path `usage_cmd`. Because the znative host API only exposes arrays
through evaluated assignments, "the plugin keeps values typed in Rust and quotes every generated
assignment". The shell config's latest commit message reads "remove native usage completion since
it broke a bunch of stuff", so completion through this path is currently off.

## What this means for Nieve

- The spec is a **projection** of something richer. Nieve already knows the types, defaults,
  docs, choices (enums) and effects of an entry point's parameters, so it can *emit* a usage spec
  instead of asking anyone to write one.
- Values reach the program as **typed values**, not strings in environment variables.
- Completions should go through **one engine** (`usage complete-word` semantics) fed by the
  program's own spec, so parsing and completion cannot drift. See
  [nieve run](/notes/nieve-run#usage-spec-is-a-projection).
