---
title: Sources
summary: Everything the research notes cite, with versions and where to find it.
status: reference
order: 90
updated: 2026-12-10
---

## Nieve

- Repo [github.com/dxkbroom/nieve](https://github.com/dxkbroom/nieve), `origin/main` at `37a81e8`
  (Dec 10, 2026, 4:13 AM UTC-6). Read with `git show 37a81e8:<path>`.
- Docs: `docs/architecture.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/inspiration.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/embedding.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/effects.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`,
  `docs/capabilities.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/comptime.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/resources.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/requirements.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`,
  `docs/bindings.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/value_flow.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`, `docs/numeric_types.md@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9`.
- Code: `crates/nieve_analysis/src/eval/mod.rs@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9` (compile-time evaluator IR),
  `crates/nieve_embed/src/lib.rs@37a81e8b541cd3d4fbc1dde5f412ca5d8138d2d9` (embedding engine).
- Planning folder: `architecture-review.md` beside the checkout.

## Strykelang and FuseVM

- Strykelang checkout `~/ghq/github.com/MenkeTechnologies/strykelang` at `099249294`
  (Nov 14, 2026, 12:56 AM UTC-6). Version `0.17.62`.
- FuseVM `0.26.7`, read from `~/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/fusevm-0.26.7`.
  No standalone FuseVM checkout exists on the machine.
- Zshrs checkout beside strykelang; only its `Cargo.toml` FuseVM pin was read.
- Upstream: [FuseVM](https://github.com/MenkeTechnologies/fusevm),
  [docs](https://menketechnologies.github.io/fusevm/).

## Pydantic Monty

- [github.com/pydantic/monty](https://github.com/pydantic/monty), shallow clone at `7a37d3d`.
- `docs/quickstart/rust.md`, `docs/host-functions.md`, `docs/host-objects.md`,
  `docs/snapshots.md`, `docs/resource-limits.md`, `crates/monty/src/run_progress.rs`,
  `crates/monty/src/bytecode/vm/mod.rs`.
- [Monty docs site](https://pydantic.dev/docs/monty/).

## Lua

- [Lua 5.4 reference manual](https://www.lua.org/manual/5.4/manual.html): sections 2.2 (environments),
  4.4 (error handling in C), 4.5 (handling yields in C), 4.6 (functions and types) and 4.7 (debug
  interface).

## luastd

- Checkout `tries/2026-11-18-kbstd-lua/luastd (beside the Nieve tries folder)` at `2553d40`.
- `README.md`, `PLAN.md`, `GLOSSARY.md`, `docs/adr/0001`-`0010`, `docs/process.md`,
  `docs/todo/async-runtime-roadmap.md`, `docs/todo/flow-api-sketch.md`.
- Stubs in `crates/luastd_runtime/definitions/luastd/` (`async.lua`, `flow.lua`, `fs.lua`,
  `process.lua`, `env.lua`, `error.lua`); `src/lib.rs`, `src/prompt.rs`, `src/select.rs`,
  `src/permissions.rs`, `src/sandbox.rs`, `src/fs.rs`.

## usage

- [usage.jdx.dev](https://usage.jdx.dev/) read on Dec 10, 2026: [spec](https://usage.jdx.dev/spec/),
  [top-level](https://usage.jdx.dev/spec/reference/), [cmd](https://usage.jdx.dev/spec/reference/cmd),
  [arg](https://usage.jdx.dev/spec/reference/arg), [flag](https://usage.jdx.dev/spec/reference/flag),
  [complete](https://usage.jdx.dev/spec/reference/complete),
  [scripts](https://usage.jdx.dev/cli/scripts), [completions](https://usage.jdx.dev/cli/completions).
- The installed `usage 7.3.0`: `usage --help`, `usage generate completion --help`,
  `usage complete-word --help`.

## Shell setup, zshrs and strykelang

- The shell dotfiles repo (`dot-shell`) at `c99e8d9`: `README.md`, `dot_shell/zshrs/` (README,
  `docs/zshrs/`, `.zshrc`, `config/completion.zsh`, `functions/usageex-*`,
  `plugins/usage-zshrs/README.md`), `dot_shell/fish/` (`config.fish`, `functions/sync.fish`),
  `docs/fish-argparse-vs-usage-spec.md`, `docs/stryke/`.
- zshrs checkout `~/ghq/github.com/MenkeTechnologies/zshrs` at `cbaa1c6c` (Nov 29, 2026): README.
- strykelang checkout at `099249294`: README sections 0x00-0x03.

## Nieve, second pass

- `origin/main` at `142b3eb` (Dec 10, 2026, 5:46 AM UTC-6): `docs/effects.md@142b3ebca2e54b2827160b8b178a14605a98069b`,
  `docs/capabilities.md`, `docs/requirements.md`, `docs/errors.md`, `docs/embedding.md`,
  `docs/generics.md`, `docs/typed_literals.md`, `docs/numeric_types.md`,
  `docs/reference/syntax/{pipeline,lambda,string,attribute,defer,package}.md`,
  `examples/host/`, `crates/nieve_core_lib/nv/src/{fs,iter}.nv`.
- The strings proposal beside the checkout: `strings/02-interpolation.md` and
  `strings/03-typed-interpolated-literals.md`.
