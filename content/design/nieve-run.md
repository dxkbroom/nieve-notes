---
title: nieve run, entry points and usage-spec
summary: Proposal for how a Nieve program is run. The entry point's signature becomes the CLI, projected to a usage spec for help, parsing and completion; shebang scripts, subcommands, exit codes, grants, caching and signals.
status: proposal
order: 30
updated: 2026-12-10
---

> **Status.** A proposal, pending review. As of Dec 13, 2026, a minimal `nieve run` (#153),
> embedding (#158) and the command-line stack (#168 to #172) are merged. A separate effort is building a minimal `nieve run`; this
> note is the target it can grow into, and the MVP slice at the end is the part worth matching first.
> Background: [usage-spec](/notes/usage-spec), [Host operations](/notes/host-operations).

## The short version

- **The signature is the CLI.** `main`'s parameters declare positionals and flags, with types,
  defaults, docs and choices. Nobody writes argument parsing or a separate spec.
- **usage-spec is a projection.** `nieve` emits a usage KDL spec from the signature, parses argv
  with usage's parser, and answers completion with usage's engine. The spec, help, parser and
  completions cannot drift.
- **Values arrive typed.** An `Int` flag is an `Int`; an enum parameter is validated and completed
  from its cases; a `Path` completes as a path.
- **Everything is checked before the first effect.** Parse errors, validation and missing grants
  fail before the VM starts.

## A script

```nieve title=deploy.nv unchecked
#!/usr/bin/env -S nieve run
#![cli::app(name: "deploy", version: "0.3.0")]
#![run::grants(run: ["git", "kubectl"], read: ["."], env: ["KUBECONFIG"])]

#[meta::doc(#:md("Target environment."))]
pub enum Environment { Dev, Staging, Prod }

pub enum Service { Api, Web, Worker }

#[meta::doc(#:md("Deploy one service to an environment."))]
pub function main(
    #[meta::doc(#:md("Service to deploy."))]
    _ service: Service,
    #[cli::short("e")]
    environment: Environment = .Dev,
    #[cli::short("n")]
    dry_run: Bool = false,
    #[cli::count, cli::short("v")]
    verbose: Int = 0,
    #[cli::env("DEPLOY_TAG")]
    tag: Option<String> = .None,
) -> Unit throws DeployError {
    let rev = Cmd "git rev-parse --short HEAD".text();
    if verbose > 0 { print("deploying \(service) at \(rev) to \(environment)") };
    if dry_run { return; }
    Cmd "kubectl rollout restart deploy/\(service)".check();
}
```

```text title=terminal
$ ./deploy.nv --help
Deploy one service to an environment.

Usage: deploy [-e --environment <environment>] [-n --dry-run] [-v --verbose]... [--tag <tag>] <service>

Arguments:
  <service>  Service to deploy.  [possible values: api, web, worker]

Flags:
  -e, --environment <environment>  Target environment.  [default: dev] [possible values: dev, staging, prod]
  -n, --dry-run
  -v, --verbose...
      --tag <tag>                  [env: DEPLOY_TAG]
  -h, --help
  -V, --version
```

## Signature to spec

| Nieve parameter | usage node |
| --- | --- |
| `_ file: Path` (unlabeled) | `arg "<file>"` with `complete type="path"` |
| `_ file: Option<Path>` | `arg "[file]"` |
| `_ files: Vec<Path>` | `arg "<files>..."` (add `#[cli::min(0)]` for `[files]...`) |
| `force: Bool = false` (labeled) | `flag "--force"` |
| `verbose: Int = 0` with `#[cli::count]` | `flag "-v --verbose" count=#true` |
| `user: String` (no default) | `flag "--user <user>" required=#true` |
| `user: Option<String> = .None` | `flag "--user <user>"` |
| `include: Vec<String> = []` | `flag "--include <include>" var=#true` |
| `color: Bool = true` | `flag "--color" negate="--no-color" default=#true` |
| enum type | `choices` from the cases, `snake_case` |
| default value | `default=` (compile-time evaluated, so it is a constant) |
| `#[cli::env("X")]` | `env="X"` |
| `#[cli::short("v")]`, `#[cli::alias("..")]`, `#[cli::hide]` | short spelling, `alias`, `hide=#true` |
| `#[meta::doc(..)]` | `help=`, first paragraph; the rest becomes `long_help` |
| `#[cli::complete(branches)]` | `complete run=…` backed by a Nieve function (below) |
| `#[cli::validate(port_range)]` | runs a non-suspending Nieve predicate before start |
| `#[cli::conflicts("stdin")]`, `#[cli::requires(..)]`, `#[cli::flag_group(..)]` | `conflicts`, `requires`, `group` |
| struct parameter of a `#[cli::args]` type, or a field with `#[cli::flatten]` | a `flagset` + `use`: every field becomes a flag |
| struct type marked `#[cli::global]` | its flags with `global=#true` |
| `#[cli::subcommands]` enum parameter or `#[cli::subcommand]` field | a `cmd` per variant; `Option<E>` optional, bare `E` is `subcommand_required` (see [Subcommands](#subcommands)) |
| a type with a `FromArg` impl | `arg` with that type's completion hint (for example `Url`, `Duration`) |

Rules that keep it predictable:

- **Unlabeled means positional, labeled means flag.** Nieve's external-label convention already
  separates them (`docs/signatures.md`).
- **Only constant defaults.** A default that needs a call at run time is rejected for an entry point
  (it would have to run before parsing).
- **Every parameter type must implement `FromArg`** (parse from a string, give a completion hint).
  Bundled impls cover the numeric types, `String`, `Bool`, `Path`, `Duration`, `Url`, `Version`,
  enums without payloads, `Option<T>` and `Vec<T>`.

## Subcommands

**Revised 2026-12-10.** The first version made single-file scripts use structs and packages use one
module file per group with `#![cli::mount]`. That makes a package's command tree a layout
decision, which is the multi-file requirement the user didn't want. The redesign takes usage-rs's
shape instead ([subcommands](https://usage.jdx.dev/rust/subcommands), [dispatch](https://usage.jdx.dev/rust/dispatch)):
**a command tree is ordinary types, declared where the author likes, in one file or many.**

- **A group of subcommands is an enum.** Each variant is a command. A variant carries a struct
  (`#[cli::args]`), inline fields, or nothing (a unit variant).
- **Flags and arguments are fields.** Labeled fields are flags, `#[cli::arg]` fields are
  positionals (the same rule as function parameters: labeled is a flag, unlabeled is positional).
- **Nesting is a field.** A struct or an inline variant carries `#[cli::subcommand] command: Sub`;
  `Option<Sub>` makes it optional and a bare `Sub` makes it required (usage's
  `subcommand_required`).
- **Dispatch is a `match`.** `main` receives the parsed enum and matches it. The checker's
  exhaustiveness check is usage-rs's "a command added to the enum and not implemented is a compile
  error".
- **No module keyword, no mount, no required layout.** Which file a type lives in is an ordinary
  import. Nothing is discovered by scanning files.

### One file, any tree

```nieve title=tool.nv unchecked
#!/usr/bin/env -S nieve run
#![cli::app(name: "tool", version: "0.3.0")]

pub enum Untracked { Normal, All, No }

// Shared flags: a struct parameter of main is flattened, and global makes them inherited.
#[cli::global]
pub struct Output {
    #[cli::short("q")] quiet: Bool = false,
    json: Bool = false,
}

#[cli::args]
pub struct Status { untracked: Untracked = .Normal }

#[cli::args]
pub struct Switch {
    #[cli::arg] branch: String,
    create: Bool = false,
}

#[cli::args]
pub struct History {
    #[cli::short("n")] dry_run: Bool = false,
    #[cli::subcommand] command: HistoryCommand,            // required: tool history <drop|reword|rebase>
}

#[cli::subcommands]
pub enum HistoryCommand {
    #[cli::destructive] Drop { #[cli::arg] commit: String },
    Reword { #[cli::arg] commit: String, message: String },
    Rebase(Rebase),
}

#[cli::args]
pub struct Rebase {
    interactive: Bool = false,
    #[cli::subcommand] command: Option<RebaseCommand>,     // optional: bare "rebase" is allowed
}

#[cli::subcommands]
pub enum RebaseCommand {
    Start { #[cli::arg] onto: String },
    Continue,
    Abort,
}

#[cli::subcommands]
pub enum Command {
    #[cli::default] Status(Status),                        // "tool" alone means "tool status"
    #[cli::alias("sw")] Switch(Switch),
    History(History),
}

pub function main(output: Output, _ command: Command) -> Unit throws GitError {
    match command {
        .Status(args) -> status(output, args.untracked),
        .Switch(args) -> switch(output, args.branch, create: args.create),
        .History(history) -> match history.command {
            .Drop(commit:) -> drop(output, commit, dry_run: history.dry_run),
            .Reword(commit:, message:) -> reword(output, commit, message, dry_run: history.dry_run),
            .Rebase(rebase) -> rebase_command(output, rebase),
        },
    }
}
```

This file passes today's `nieve check` against a stub `cli` host package that declares the
attributes (handlers are elided in the snippet; the checked version returns `Int`). Two things the
checker already gives for free, checked the same way:

```text title=nieve check
nv::semantic::non_exhaustive_match       match `command` is not exhaustive; missing `.History(_)`
nv::semantic::unknown_variant            unknown variant `Swich`
```

Notes on the form:

- **Defaults need a struct payload.** An inline variant (`Reword { commit: String, message: String }`)
  has no field defaults in today's grammar (`create: Bool = false` inside a variant is a syntax
  error), so a command with optional flags carries a `#[cli::args]` struct, as usage-rs's variants do.
  Required-only commands can stay inline.
- **`#[cli::default]` sits on the variant**, not on the root, so it cannot name a command that
  doesn't exist (usage-rs reports that at build time; here it is simply impossible to write).
  It projects to the root's `default_subcommand`.
- **`name`, `alias`, `hide`, `effect`** go on variants (`#[cli::name("sw")]`, `#[cli::alias]`,
  `#[cli::hide]`, `#[cli::destructive]`); variant names become kebab-case command names
  (`CherryPick` → `cherry-pick`). `#[meta::doc]` on a variant is that command's help, on a field
  that flag's help.
- **A struct reused under two variants** is allowed (usage-rs allows the same `Args` type under more
  than one variant).
- **Flatten** is a field attribute: `#[cli::flatten] listing: Listing` splices another struct's
  flags into this command. It projects to a usage `flagset` plus `use`, exactly as usage-rs emits
  it. A flattened struct may not carry subcommands. The stub check:

```nieve title=flatten.nv
#[cli::args]
pub struct Listing { no_header: Bool = false, format: Option<String> = .None }

#[cli::args]
pub struct Config {
    #[cli::short("f")] file: Option<String> = .None,
    #[cli::flatten] listing: Listing,
}

#[cli::subcommands]
pub enum Command { Config(Config), Ls(Listing) }
```

### Projection

The tree above projects to this spec (derived by hand from the rules; the projection itself is
not implemented):

```kdl title=tool.usage.kdl
bin "tool"
version "0.3.0"
default_subcommand "status"
flag "-q --quiet" global=#true
flag "--json" global=#true
cmd "status" {
    flag "--untracked <untracked>" default="normal" { choices "normal" "all" "no" }
}
cmd "switch" {
    alias "sw"
    arg "<branch>"
    flag "--create"
}
cmd "history" subcommand_required=#true {
    flag "-n --dry-run"
    cmd "drop" effect="destructive" { arg "<commit>" }
    cmd "reword" {
        arg "<commit>"
        flag "--message <message>" required=#true
    }
    cmd "rebase" {
        flag "--interactive"
        cmd "start" { arg "<onto>" }
        cmd "continue"
        cmd "abort"
    }
}
```

### Splitting into files is optional

The same tree can live in several files without any new declaration, because a variant payload is
just a type:

```nieve title=src/remote.nv
#![scope::import(cli::api, as: cli)]

#[cli::args]
pub struct Add { #[cli::arg] name: String, #[cli::arg] url: String }

#[cli::subcommands]
pub enum RemoteCommand { Add(Add), List }
```

```nieve title=src/main.nv
#![scope::import(cli::api, as: cli)]
#![scope::import(remote, types: [RemoteCommand])]
#![cli::app(name: "tool")]

#[cli::subcommands]
pub enum Command {
    Remote(RemoteCommand),        // tool remote add <name> <url> | tool remote list
    Version,
}

pub function main(_ command: Option<Command>) -> Int {
    match command {
        .None -> 0,
        .Some(.Remote(sub)) -> 1,
        .Some(.Version) -> 2,
    }
}
```

(That two-file package passes `nieve check` against the stub too.) `remote.nv` is a plain module
anyone can import and test; it is a subcommand only because `Command` mentions its enum. There is no
`#![cli::mount]` and no module annotation, so two binaries in one package can reuse the same
`RemoteCommand` under different roots, and a library module never becomes a command by accident.

### Flat commands: functions as sugar

For task-runner style scripts where every command is just a function, the previous
`#[cli::command]` form stays as sugar for "an enum variant whose payload is this function's
parameters". It needs no enum and no struct, and a `path:` places a command under a group name
without declaring the group:

```nieve title=tasks.nv
#![scope::import(cli::api, as: cli)]
#![cli::app(name: "tasks")]

#[cli::command]
pub function build(release: Bool = false) -> Int { 0 }

#[cli::command(path: ["db", "migrate"])]            // tasks db migrate [steps]
pub function migrate(_ steps: Int = 1) -> Int { 0 }
```

`#[cli::command]` functions are collected from the entry module only, never by scanning. This form checks against the stub too. (Proposed, not checked: mixing it with an enum in the same
file, where the functions become variants of an implicit enum merged with the declared one.) Use the enum form when the tree is deeper than one level, when commands share a
struct of flags, or when you want the exhaustive `match`.

### What usage-rs has that Nieve does not copy yet

| usage-rs | Nieve status |
| --- | --- |
| `#[usage(run)]` generated dispatch, `run_with` context, `run_async` | **The `match` is the dispatch.** A `Run` trait with an `impl` per payload can come later; a context is just a parameter or a requirement (`#[cli::command]` functions can `requires` a host capability). Async needs nothing: suspension is inferred. |
| `external_subcommand` (catch-all `Vec<String>`) | Later: `#[cli::external] External(Vec<String>)`, for git-style plugin commands (maps to usage's `external_subcommand`). |
| `multicall`, executable `view`s | Later; `nieve install` launchers cover the common case. |
| `mount` (dynamic subcommands from a program, like mise tasks) | Later; completion-only in usage, so it fits `nieve complete`. |
| `value_enum` | Already how enums work: a payload-free enum parameter is `choices`. |
| depth limit 16 | Same limit for projection. |

### Rules for every form

- The root is `main`: its unlabeled enum parameter is the root subcommand slot (`Option<Command>`
  for optional), its struct parameters are flattened flags, its other labeled parameters are flags
  on the root command.
- **Names.** Command names are kebab-case; a name that shadows the prelude is fine because it is a
  variant, not a function (`Add` was `nv::semantic::shadows_prelude` as a function in a module).
- `#[cli::default]` on at most one variant per enum; without it and with a bare (non-`Option`)
  slot, the group requires a subcommand.
- **Globals** (`#[cli::global]`) apply to the command and every command beneath it, one `flagset`.
- The local `spec-grit` corpus (global flags, default subcommand, nested required groups, aliases)
  is the test: projecting the Nieve version must produce a spec equivalent to the hand-written
  `.usage.kdl`.
- **Why still no inline `module` block?** It would be the only way to open a module without a
  file, with its own scope and import rules. An enum already is "a named set of alternatives in one
  place", which is the thing a command group is.

## Usage-spec is a projection

```text title=commands
nieve spec deploy.nv               # print the projected KDL
./deploy.nv --usage-spec           # the same, from a shebang script
nieve run deploy.nv -- --help      # help rendered from the spec
nieve complete deploy.nv -- deploy -e st     # one candidate per line, usage complete-word semantics
nieve completions fish deploy.nv --install   # writes a fish completion shim for ./deploy.nv
```

- **Parsing** uses usage's Rust parser (the `usage-lib` crate) on the projected spec, then
  converts each bound value with `FromArg`. One parser for scripts, the shell and completion.
- **Completion** follows usage's `complete-word` contract, so `usage generate completion fish deploy
  --usage-cmd "deploy --usage-spec" --cache-key <hash>` works unchanged. `nieve completions` writes
  a shim that calls `nieve complete` directly, so no `usage` install is needed, which is the same
  trade the usage Rust framework makes.
- **Dynamic completers are Nieve functions.** `#[cli::complete(branches)]` names a function such as
  `function branches(_ prefix: String) -> Vec<Candidate>`. It runs in a separate, read-only
  execution with a 200 ms budget and only the grants the script declared for completion
  (`#![run::grants(complete: [...])]`). In the projected KDL it appears as
  `complete run="deploy --complete-arg service {words}"`, so external tools still work.
- **Cached by content hash.** The spec is cached with the compiled chunk (below); `--cache-key` is
  the chunk hash, so a completion shim never runs the compiler on Tab.
- **Effects flow into the spec.** usage's `cmd effect="read|write|destructive"` is derived from the
  host operations a command reaches: only reads means `read`, any write operation means `write`, and
  an operation marked `#[host::destructive]` (`fs.remove`, `process.kill`) means `destructive`.

## Entry points

| Entry | Declared by | Run with |
| --- | --- | --- |
| Script main | `main` in the file | `nieve run file.nv`, or the shebang |
| Package binaries | `#![project::bin(name: "deploy", entry: deploy::main)]` in `package.nv` | `nieve run -p app deploy`, `nieve install` puts a launcher on PATH |
| Default | `src/main.nv` `main`, when the package declares no bin | `nieve run` in the package |
| Tasks | `#[cli::command]` functions (or a subcommand enum) in `tasks.nv` | `nieve task <name>` (a typed alternative to `tasks.toml`) |
| Tests | `#[test]` functions | `nieve test` ([design](/notes/nieve-test)) |
| Shell commands | `#[cli::command]` functions or subcommand enums loaded by the shell's rc module | typed at the prompt ([Shell language](/notes/shell-language)) |
| Embedder entry | any `pub` function | `program.start("name", args, grants, limits)` |
| One-liner | `nieve -e 'print(add(1, 2))'` | expression wrapped in a synthetic `main` |

An entry function may take only `FromArg` parameters (for CLI entries) or encodable values (for
embedder entries); it may suspend and throw.

## Exit codes and errors

| Outcome | Exit status | Output |
| --- | --- | --- |
| `main` returns `Unit` | 0 | |
| `main` returns a value implementing `ExitStatus` | that value | |
| Argument error (parse, validation) | 2 | usage-style message and the synopsis |
| Typed error escapes `main` | 1, or the error's `ExitStatus` impl | the rendered `Report` with source spans |
| `Cause::Denied` | 77 (`EX_NOPERM`) | which operation and descriptor were denied |
| Missing host operation at preflight | 69 (`EX_UNAVAILABLE`) | the operations this host does not implement |
| Cancelled by SIGINT | 130 | nothing extra; cleanup has run |
| Defect, budget exhausted | 70 (`EX_SOFTWARE`) | defect report |

`--json-errors` renders the same reports as JSON on stderr, matching the `--json` convention the
local fish tools use (`{"error": …}`).

## Grants for scripts

- A script or package **declares what it needs**: `#![run::grants(read: [..], write: [..], run: [..],
  env: [..], net: [..])]`. The checker compares the declaration with the operations the entry point
  reaches and reports anything reached but not declared, so the declaration cannot silently lie.
- **Trust on first run, by content hash** (accepted, Q4). The first `nieve run` of a script prints its grants and
  asks once; the answer is stored keyed by the source hash, like `mise trust`. An edit that widens
  the grants asks again; an edit that keeps them does not.
- **Flags override**: `--allow-read=.`, `--allow-run=git`, `--deny-net`, `--allow-all`,
  `--no-prompt` (deny instead of asking, for CI).
- **Prompts at run time** for anything in the ask state go through the CLI host's terminal prompt,
  as a slow answer to the request ([Host operations](/notes/host-operations#authority-grants-checks-prompts)).

## The run lifecycle

```text title=nieve_run
1. resolve      file | package bin | -e expression
2. load         chunk cache hit? ($XDG_CACHE_HOME/nieve/<hash>.nvc: chunk + spec + reach set)
                miss: parse, check, lower, write the cache entry
3. spec         projected usage spec (from the cache entry)
4. parse argv   usage parser -> FromArg conversions -> typed args, or exit 2
5. grants       declared grants ∩ trust store ∩ flags; preflight required ops vs host ops
6. start        program.start(entry, args, grants, limits) inside a root `tasks` scope
7. drive        tokio driver answers requests concurrently; SIGINT cancels the root scope,
                a second SIGINT within 2 s exits immediately with 130
8. exit         map the Exit to a status, flush stdout and stderr sinks
```

The cache key is a hash of the source files, the `nieve` version and the registered host
descriptors, the same idea as zshrs's and stryke's rkyv script caches. A cache hit skips the
parser, the checker and lowering, so a warm script start is chunk deserialization plus argv
parsing.

## The MVP slice

What a first `nieve run` needs, in order:

1. `nieve run file.nv [args]` calling `main` with **no parameters**, `print` as the only host
   operation, exit codes for success, typed error and defect.
2. Unlabeled `String` and labeled `Bool`/`String`/`Int` parameters, projected to a spec, parsed
   with usage's parser; `--help` and `nieve spec`.
3. Shebang support (`#!` line skipped by the lexer) and `nieve complete`.
4. Enums as choices, `Option` and `Vec`, `#[cli::short]`, `#[meta::doc]` help.
5. `sys::env` and `sys::process.run` with `--allow-*` flags; the chunk cache.
6. Subcommand enums, globals, dynamic completers, grants declarations and the trust store.
