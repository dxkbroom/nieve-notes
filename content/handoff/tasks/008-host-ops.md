status: merged
lane: run
next: continue

# 008 Run lane: declared host operations and the first sys packages

## Goal
Host operations as designed: operations are declared in `.nv` host packages, a host implements them
behind a dispatcher, and `nieve run` gets real `sys::env`, `sys::process`, `sys::time` and `sys::fs`
implementations. They answer synchronously on the interpreter for now.

## Context
- Take this task after 004 (same lane; the lowest ready number wins), on top of the last branch of
  the 004 stack.
- Design: [Host operations](http://localhost:4317/notes/host-operations) (the idea, three kinds of
  operation, the sys MVP, authority, the Rust side), [Host boundary](http://localhost:4317/notes/host-boundary),
  [luastd](http://localhost:4317/notes/luastd). luastd source for behaviour:
  `/home/kbroom/dxkbroom/Projects/tries/2026-11-18-kbstd-lua/luastd` (read-only).
- Decisions D3, D4, D16. Preflight and grants are `host/07` (a later task); do not build them here.

## Scope (one PR per branch, stacked)
1. `host/01-declared-ops`: stable operation identity (`#[host::op(name:, since:)]`), a registry of
   declared operations per host package, preflight data (`required_ops`) and a missing-implementation
   failure (exit 69) at start; the existing `sys::io`, `sys::env`, `sys::process` move onto it.
2. `host/02-sys-core`: `sys::env` (`get`, `has`, `set`, `unset`, `vars`, `cwd` over an overlay),
   `sys::process` (`run` with argv as data, IO modes `.Pipe` `.Inherit` `.Null` `.File` `.Bytes`, a
   nonzero exit is a status), `sys::time` (`now`, `monotonic`, `sleep`), `sys::random` (seedable).
3. `host/03-sys-fs`: `read`, `read_text`, `write`, `append`, `list`, `stat`, `mkdir`, `remove`,
   `rename`, `copy`, `temp_dir`, `walk`, `glob`.
4. `host/04-sys-term-permissions`: `sys::term` (`is_tty`, `size`, `stdin`/`stdout`/`stderr` as
   whole-value reads and writes for now), `sys::permissions.query` (always `Granted` until
   `host/07`), `sys::signal` declared and unimplemented.
- Each PR has examples under `examples/run/` or `examples/host/`, tests, and docs.

## Out of scope
- Streams and resources with credit (`host/05`), `sys::net` (`host/06`), grants and prompts
  (`host/07`), anything needing suspension.

## Checks
- The merge gate; `rumdl check`.

## Done when
- Four drafts stacked on the run lane's last branch, gate green on each, and
  `reports/008-host-ops.md`.

## Review notes
Dec 10 (planner): start on top of the rebased `runtime/07` once 004 is merged or rebased.

Dec 13, 4:11 AM (planner): merged #204 to #207 as `4cd05de` after rebasing onto main. Planner fix on
top: `fs.write` and `fs.append` truncated characters above U+00FF with a lossy cast; they now refuse
them, and `fs.write_text` and `fs.append_text` (UTF-8) were added with an example and a unit test.
Later: `glob` matches `*` across `/` and backtracks exponentially, and `fs_roundtrip.nv` uses a fixed
temp path; fold both into the next host task.
