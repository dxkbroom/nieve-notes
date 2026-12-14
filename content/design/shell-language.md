---
title: Nieve as a shell language
summary: Proposal for using Nieve as a scripting and interactive shell. Commands as typed values built at compile time, a small command-line mode at the prompt, commands defined in Nieve with completion from their signatures, pipelines, job control, and how it relates to zshrs, fish and strykelang.
status: proposal
order: 40
updated: 2026-12-10
---

> **Status.** A proposal, pending review. It leans on [nieve run](/notes/nieve-run) for scripts and
> specs, on [Host operations](/notes/host-operations) for processes and streams, on the strings
> stack's typed interpolated literals (`Sql "…\(x)…"` built through `FromInterpolation`), and on
> what the local setup actually does ([Shells in use](/notes/shells)).

## Goals and non-goals

**Goals.** Replace the fish functions (`sync`, `ship`, `pr`, `cdtag`) with typed Nieve that has
completion for free; run Nieve scripts from any shell with a shebang; offer an interactive
`nieve sh` with vi editing, history, autosuggestions and completion that covers both Nieve
commands and the external tools already described by usage specs and fish completions; and
**become the login shell** (answered: yes, Q5), with highlighting, completion and the language
server's knowledge built in rather than added through plugins.

**Non-goals.** POSIX or zsh compatibility (zshrs already does that, and Nieve can call it);
word splitting; turning strings into code at run time; a thousand global builtins.

## Commands are values

```nieve title=commands.nv
let n = 20;
let path = Path "src/main.nv";

let log = Cmd "grit --json log -n \(n) -- \(path)";   // argv: grit --json log -n 20 -- src/main.nv
let oids = log.json<GritLog>().commits.map { $0.oid };   // run, capture stdout, decode JSON

Cmd "git switch -c feat/\(name)".check();              // throws ProcessFailed on nonzero exit
let dirty = Cmd "git diff --quiet".status().failed();    // a status is not an error
let files = glob("**/*.rs");                             // Vec<Path>, via sys::fs
Cmd "rustfmt --check \(files, spread: true)".check();  // one argv element per file
```

`Cmd "…"` is a typed interpolated literal (strings stack, decision 03-1). Its builder works at
**compile time** on the fixed text and at run time only on the holes:

- **Fixed text splits into words at compile time** on whitespace; `'single quotes'` group text.
  Unbalanced quotes are a compile error (the strings stack's optional `InterpolationSegments`
  validation, decision 03-8).
- **A hole is exactly one argv element**, whatever it contains: spaces, quotes, `;`, `$(…)`. There
  is no word splitting and no injection. A hole glued to text joins that word
  (`deploy/\(service)` is one element).
- **Spreading is explicit**: `\(files, spread: true)` takes a `Vec` and adds one element per item.
- **No implicit globbing.** `glob(…)` is an ordinary call that returns `Vec<Path>` and fails when
  nothing matches, like fish and zsh, not like bash.
- **The program is resolved at run time** on the overlay `PATH`, and the grant check uses the
  resolved executable (luastd's rule).
- **Editor support inside the literal.** With the usage spec of the first word available
  (`grit`, `gh`, `herdr` already have specs in the local config), the literal's embedded language
  service (strings decision 03-9) completes and checks flags inside `Cmd "…"`.

The `Cmd` value is a builder over `sys::process`:

| Method | Result | Behavior |
| --- | --- | --- |
| `.run()` | `Output { status, stdout: Bytes, stderr: Bytes }` | captures both, 8 MiB default limit each |
| `.status()` | `ExitStatus` | inherits stdio; nonzero is a value |
| `.check()` | `Unit` | inherits stdio; `throws ProcessFailed` on nonzero |
| `.text()` | `String` | stdout as UTF-8 without the trailing newline; throws on nonzero |
| `.json<T>()` | `T` | stdout decoded into `T`; throws `ProcessFailed \| DecodeError` |
| `.lines()` | `Source<String, IoError>` | streams stdout with backpressure |
| `.spawn()` | `Child` | live process, scoped to the current `resource_scope` |
| `.pipe(next)` | `Pipeline` | connects stdout to `next`'s stdin with an OS pipe |
| `.env(k, v)`, `.cwd(p)`, `.stdin(..)`, `.stderr(..)` | `Cmd` | luastd's options as builder calls |

## A fish function, rewritten

The local `sync.fish` has helpers like these:

```fish title=sync.fish
function __sync_oid
    grit -C $argv[1] resolve --json $argv[2] 2>/dev/null | jq -r '.results[0].oid // empty'
end

function __sync_count
    set -l n (grit -C $argv[1] revs --count $argv[2] ^$argv[3] 2>/dev/null)
    test -n "$n"; and echo $n; or echo 0
end
```

```nieve title=sync.nv unchecked
struct Resolved { results: Vec<Ref> }
struct Ref { oid: String }

function oid(_ repo: Path, _ rev: String) -> Option<String> {
    try { Cmd "grit -C \(repo) resolve --json \(rev)".stderr(.Null).json<Resolved>() }
        .ok()
        .and_then { $0.results.first() }
        .map { $0.oid }
}

function ahead(_ repo: Path, _ rev: String, of base: String) -> Int {
    try { Cmd "grit -C \(repo) revs --count \(rev) ^\(base)".stderr(.Null).text() }
        .ok()
        .and_then { Int.parse($0) }
        .unwrap_or(0)
}

#[cli::command, meta::doc(#:md("Bring every worktree up to date with its base."))]
pub function sync(all: Bool = false, json: Bool = false) throws SyncError {
    let trees = if all { worktrees() } else { [current_worktree()] };
    let reports = tasks {
        trees.map { tree -> spawn { sync_one(tree) } }.map { $0.await() }
    };
    if json { print(reports |> to_json) } else { reports.each { print($0) } }
}
```

No `jq`: the JSON is decoded into a struct. No `2>/dev/null` parsing tricks: errors are values.
The worktrees sync concurrently, each `grit` call a separate request. `--all` and `--json` come
from the signature, with completion.

## The prompt: two modes, one language

At the prompt, a line is either a **Nieve statement** or a **command line**:

- It is Nieve if it starts with a keyword (`let`, `var`, `function`, `if`, `for`, `while`, `match`,
  `struct`, `enum`, `return`), with `(`, or with a name bound in the session followed by `(`, `.`
  or `|>`.
- Otherwise it is a command line. A leading `:` forces Nieve and a leading `!` forces a command,
  for the rare ambiguous case.

```text title=nieve sh
~/nieve ❯ git status --short                      # command line: external program
~/nieve ❯ let branch = Cmd "git branch --show-current".text()
~/nieve ❯ git log --oneline -n 5 \(branch)          # a Nieve value as one argument
~/nieve ❯ rg -l TODO src | wc -l                    # process pipeline: bytes between processes
~/nieve ❯ rg -l TODO src |> lines |> $$.count()     # |> turns stdout into a Nieve value
3
~/nieve ❯ cargo test > test.log 2>&1 &              # redirection and a background job
[1] cargo test
~/nieve ❯ sync --all                                # a #[cli::command] defined in Nieve
~/nieve ❯ cd \(worktree("strings"))                 # cd is a session builtin
```

The **command-line grammar** is small and fixed, and it desugars to the same `Cmd` and
`Pipeline` values, so it has the same guarantees:

| Syntax | Meaning |
| --- | --- |
| words, `'…'`, `"…"` | argv elements; `"…"` allows `\(expr)` |
| `\(expr)` | a Nieve value, one element (`\(xs, spread: true)` for many) |
| `$NAME` | an environment variable from the session overlay (muscle memory; one element) |
| `*`, `**`, `?`, `{a,b}` | glob and brace expansion by the runtime; no match is an error |
| `\|` | OS pipe between processes |
| `\|>` | the stage's stdout, as a `ByteSource`, into a Nieve pipeline stage |
| `>`, `>>`, `<`, `2>`, `2>&1`, `&>` | redirections |
| `&&`, `\|\|`, `;`, `!` | sequencing on exit status |
| `&` | run as a background job |

The result of a Nieve line is printed with its `Display` (or `Debug` when there is no `Display`),
the way a REPL prints values.

## Commands written in Nieve

```nieve title=~/.config/nieve/shell/nav.nv unchecked
#![scope::import(sys::shell, members: [shell])]

#[cli::command, meta::doc(#:md("Make a directory and enter it."))]
pub function mkcd(_ dir: Path) throws FsError {
    fs.mkdir(dir);
    shell().cd(dir);
}

#[cli::command, meta::doc(#:md("Jump to a tagged directory."))]
pub function cdtag(#[cli::complete(tag_names)] _ tag: String) throws TagError {
    shell().cd(lookup_tag(tag));
}

function tag_names(_ prefix: String) -> Vec<Candidate> throws TagError {
    load_tags().filter { $0.name.starts_with(prefix) }.map { Candidate(value: $0.name, help: $0.path.display()) }
}
```

- The shell loads the modules under `~/.config/nieve/shell/` into its session at startup (from the
  chunk cache when unchanged). Every `#[cli::command]` becomes a command with help and completion
  projected from its signature ([nieve run](/notes/nieve-run#signature-to-spec)).
- **Session state needs a requirement.** `shell()` is the `sys::shell` requirement: `cd`, the env
  overlay, aliases, history and jobs of the *interactive session*. Commands loaded into the session
  get it; a script run with `nieve run` does not, the same rule as a Unix child process that cannot
  `cd` its parent. This is how `cdtag` and fish's `try` (which sources generated code) become
  possible without `eval`.
- The same file can be a standalone script too: `nieve run nav.nv cdtag work` works for every
  command that does not require `shell`.

## Completion

One completion engine (usage's `complete-word` semantics), fed from several sources in order:

1. **Nieve commands**: specs projected from signatures; dynamic completers are Nieve functions.
2. **usage specs on `NIEVE_USAGE_PATH`**: defaults include `~/.config/fish/usage` and the zshrs
   functions folder, so the existing `spec-grit`, `spec-gh`, `spec-herdr` and `usageex-*` specs
   work unchanged.
3. **Self-describing binaries**: programs that print `--usage-spec` (or `__usage_spec__`), cached
   by binary path and mtime.
4. **A fish bridge** for tools that only have fish completions (the local `mise.fish`, `lx.fish`):
   ask `fish -c 'complete --do-complete …'` in a long-lived subprocess. Pragmatic, optional, and
   the reason not to start from zero.
5. **Paths** as the fallback, with usage's `path:ext` filtering.

In Nieve mode, completion comes from the shell's analysis session (the same Salsa database the
LSP uses): bindings, members, imports, labels.

## Pipelines and jobs

- `a | b | c` is a `Pipeline` of OS processes connected by pipes; Nieve never copies those bytes.
  `pipeline.wait()` returns every stage's status (luastd's `Pipeline:wait().stages`); the line's
  status is the last stage's, and `pipefail` behavior is a session option.
- `… |> stage` hands stdout to Nieve as a `ByteSource` with credit-based backpressure, so
  `huge-command |> lines |> $$.take(10)` stops reading after ten lines and the producer is
  cancelled (its scope is closed).
- **Jobs are supervisor-scope children** of the session. A job owns its processes (in one process
  group) and its Nieve tasks.
- **The host owns the terminal.** The foreground job's process group gets the terminal
  (`tcsetpgrp`). Ctrl-C sends SIGINT to that group and cancels the job's scope; Ctrl-Z sends SIGTSTP
  and stops scheduling the job's Nieve tasks; `jobs`, `fg`, `bg`, `wait` and `disown` are session
  builtins.
- **PTYs** come from `sys::process.terminal` (luastd's `process-pty`) for wrapping interactive
  programs.

## As the login shell

The answer to Q5 is yes: `nieve sh` is meant to replace zshrs and fish as the login shell. That
changes what has to be built in, because there is no plugin manager to fall back on.

**Built in, not plugins.** The shell links the same crates as `nieve lsp`: the Salsa session
(`nieve_session`), the analysis and the tree-sitter grammar. Every line at the prompt is a small
edit to an in-memory document, so the shell gets what the editor gets, with no server process:

| Feature | Nieve line | Command line |
| --- | --- | --- |
| Highlighting | tree-sitter-nieve plus semantic tokens (bindings, labels, unresolved names in red) | command word by resolution (fish), flags by whether the spec knows them, `\(expr)` holes as Nieve |
| Completion | names, members, labels and imports from the session's database | usage specs, projected specs of Nieve commands, fish bridge, paths |
| Diagnostics while typing | checker diagnostics underlined before Enter; Enter on an error line shows the report instead of running | unknown flag, missing required argument, wrong choice (from the spec) |
| Hover / signature help | a key (Alt-h) shows the hover the LSP would give: inferred signature, `effects`, `requires` | the flag's `help` from the spec |
| Code actions | Alt-Enter applies quick fixes (import a name, add a label) | |
| Formatting | `nieve fmt` on a multi-line Nieve entry before it goes to history | |
| Go to definition | `:def name` opens `$EDITOR` at the declaration (Neovim) | `:def cmd` opens a Nieve command's source |

**Login duties.**

- **Startup files**: `~/.config/nieve/shell/login.nv` runs once per login shell, `rc.nv` and the
  command modules per interactive shell. Both come from the chunk cache, so a warm start parses
  nothing.
- **Environment from the old world**: an `#[shell::import_env]` step can run
  `zshrs -lc 'env -0'` or source `/etc/profile` once at login and import the result, so system
  and distro setup (Arch's `/etc/profile.d`) keeps working without Nieve reimplementing POSIX sh.
- **POSIX contexts**: `nieve sh -c 'line'` accepts one command line or Nieve line, so programs
  that run `$SHELL -c` keep working for simple commands. `SHELL` can stay pointed at zshrs while
  `nieve sh` is the login shell inside the terminal, which matches the current setup (fish
  interactive, `SHELL=zshrs`), until the `-c` path is proven.
- **Configuration**: shell options live in the `shell` section of [nieve.jsonc](/notes/nieve-json)
  (key bindings, prompt command, history, completion sources), so the JSON language server
  completes them from the schema, and the shell completes `nieve config set shell.…` from the
  same schema.
- **Safety net**: if `rc.nv` fails to check or load, the shell starts without it and prints the
  report, so a typo never locks a login.
- **Registered in `/etc/shells`** by the installer; `chsh -s` is the user's call.

## Line editing and prompt

- **reedline** (the line editor nushell uses) gives vi mode, which the fish config uses
  (`fish_vi_key_bindings`), history with search, fish-style autosuggestions from history, and
  hooks for highlighting and completion menus.
- **Highlighting**: tree-sitter-nieve for Nieve lines; for command lines, the command word is
  colored by whether it resolves (fish's behavior) and flags by whether the spec knows them.
- **Prompt**: `starship prompt --status N --cmd-duration MS --jobs J`, so the existing starship
  config keeps working.
- **History** in SQLite with cwd, status and duration per entry.

## Performance

- **Startup.** The rc modules load from the chunk cache: no parse, no check. Target: a prompt in
  under 20 ms on a warm cache.
- **Per line.** A Nieve line is a small incremental change to the session's database; only the
  new line is checked and lowered. A command line skips the checker entirely (it is desugared to
  `Cmd` calls with already-typed holes).
- **Spawning.** `posix_spawn` directly from the host; no intermediate shell process. Session
  builtins (`cd`, `jobs`, `fg`, `bg`, `exit`, `history`, `source`) never fork.
- **No coreutils reimplementation at first.** zshrs's no-fork coreutils are an optimization for a
  string-based shell; in Nieve, the `sys::fs` API already covers what scripts use `cat`, `head` and
  `wc` for, without a process.

## Compared with what is in use

| | zshrs | fish | strykelang | Nieve shell (proposed) |
| --- | --- | --- | --- | --- |
| Language | zsh, plus 8 sh dialects and fish translation | fish | Perl 5 descendant | Nieve |
| Values | strings and arrays | lists of strings | dynamic, NaN-boxed | typed, checked before run |
| Argument parsing | native `usage-zshrs` plugin | `argparse` | manual | the signature |
| Completion | compsys, plugin from specs | `complete` rules | `completions zsh` for itself | projected specs, usage specs, fish bridge |
| Structured data | `jq` | `jq` | built in | decode into structs |
| Concurrency | `async`/`await`, `pmap` on a worker pool | jobs | rayon `pmap`, channels, `pselect` | structured tasks, channels, select |
| Execution | FuseVM, rkyv chunk cache | tree-walking | FuseVM migration, rkyv cache | FuseVM, chunk cache |
| Tooling | `--fmt`, `--lsp`, `--dap` | `fish_indent` | `--fmt`, `lsp`, `--lint` | LSP features built into the prompt, `nieve fmt`, `nieve lint` |
| Safety | none by design | none | `--no-interop`, `use strict` | grants per script, argv built at compile time |

## Phasing

1. **Scripts**: `nieve run` with signatures as CLIs, `Cmd` literals, `sys::process`, `sys::fs`,
   shebang, completion shims for fish and zsh. This already replaces the fish functions.
2. **`nieve sh` REPL**: both line modes, reedline, history, completion engine with usage specs.
3. **Session commands and jobs**: rc modules, `sys::shell`, job control, PTYs, the fish bridge.
4. **Login shell** (the goal, Q5): built-in highlighting, completion, diagnostics and hover from
   the language server's crates; legacy `.profile` setup runs through `zshrs -lc` once at login
   and the environment is imported. See [As the login shell](#as-the-login-shell).
