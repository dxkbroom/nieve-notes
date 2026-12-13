# Report for 008 Run lane: declared host operations and the first sys packages

## Result

Done. Four draft PRs in `gh stack` #208 (#204–#207) on `origin/main` (`a5a4711`)
in worktree `nieve-runtime/`. Merge gate passed on each head (fmt, clippy `-D warnings`,
workspace tests with fusevm serial). No PR was marked ready or merged. Main checkout
`nieve/` was not edited.

## Changes

| Item | Detail |
| :--- | :--- |
| Stack | [#208](https://github.com/dxkbroom/nieve/stack/208): `main` ← `01` ← `02` ← `03` ← `04` |
| [#204](https://github.com/dxkbroom/nieve/pull/204) | `host/01-declared-ops` @ `3cf89f4`, base `main`, draft |
| [#205](https://github.com/dxkbroom/nieve/pull/205) | `host/02-sys-core` @ `b01e537`, base `01`, draft |
| [#206](https://github.com/dxkbroom/nieve/pull/206) | `host/03-sys-fs` @ `65534e1`, base `02`, draft |
| [#207](https://github.com/dxkbroom/nieve/pull/207) | `host/04-sys-term-permissions` @ `b4a568a`, base `03`, draft |
| Worktree | `../nieve-runtime/` |

### Per layer

1. **01** — `#[host::op(name:, since:)]`, `HostOp` registry, `required_ops` / `implemented_ops`,
   missing-op preflight exit **69**; existing `sys::io` / `env` / `process` annotated; probe
   `process.missing`.
2. **02** — `sys::env` overlay (`get`/`has`/`set`/`unset`/`vars`/`cwd`/`var_or`),
   `process.run` with argv-as-data and IoMode, `sys::time`, seedable `sys::random`; host
   dispatcher moved to `sys_host.rs`.
3. **03** — `sys::fs` whole-value path ops: read/read_text/write/append/list/stat/mkdir/remove/
   rename/copy/temp_dir/walk/glob (paths as strings).
4. **04** — `sys::term` (`is_tty`, `size`, whole-value stdin/stdout/stderr),
   `permissions.query` always `.Granted`, `sys::signal` declared and unimplemented (exit 69).

## Checks

`CARGO_BUILD_JOBS=2`; wait when load > 16. Logs: `nieve-runtime/.gate-008-logs/` (local).

| Head | `fmt` | `clippy -D warnings` | tests | rumdl (changed MD) |
| :--- | :--- | :--- | :--- | :--- |
| 01 @ `3cf89f4` | pass | pass | pass (`cargo test --workspace`) | pass |
| 02 @ `b01e537` | pass | pass | pass (`--exclude fusevm` + fusevm `--test-threads=1`) | pass |
| 03 @ `65534e1` | pass | pass | pass (same fusevm pattern) | pass |
| 04 @ `b4a568a` | pass | pass | pass (same fusevm pattern) | pass |

Parallel `cargo test --workspace` flakes on `fusevm` `v0_12_2_apis` (known); serial fusevm
pass is 5747 tests.

Smoke: `env_overlay`, `process_run`, `time_random`, `fs_roundtrip`, `term_permissions`,
`missing_host_op` / `missing_signal` (exit 69).

## Deviations and decisions

- Branched from fresh `origin/main` (`a5a4711`), not stale `runtime/*` tips.
- `process.run` IoMode parameters are required (no defaults): host forwarding does not yet
  evaluate default expressions, and trailing commas in parameter lists invent a phantom `self`.
- `sys::fs` / term use `String` paths and Latin-1/UTF-8 strings instead of `Path`/`Bytes`/
  streams; open/reader/writer and typed `FsError` throws deferred.
- `permissions.query` always `.Granted` (grants = host/07). `signal.signals` left unimplemented
  on purpose.

## Problems and open questions

None blocking. Host default-argument lowering for bodyless callables would unlock the designed
`process.run` defaults.

## Next

Planner reviews and merges stack #208 bottom-up (#204 → #207). Run lane continues with later
host slices (streams/resources, net, grants) when scheduled.
