status: merged
lane: tools
next: stop

# 010 Tools lane: nieve lint with bundled Rust rules

## Goal
`nieve lint` runs the checker and then bundled rules written in Rust, with levels, categories,
overrides from `nieve.jsonc` and JSON output. This is `lint/02-command`. `lint/01-config` (`nieve_config`)
is on `main` (`a751f54`).

## Context
- Base: `origin/main` (`a751f54` or newer). Worktree `../nieve-tools/`, branch `lint/02-command`, as the
  first branch of a new stack.
- Design: [Lint and analyzers](http://localhost:4317/notes/lint-analyzers) (verdict, tiers, the
  configuration example, precedence, CLI, bundled rule set, implementation stack) and
  [nieve.json](http://localhost:4317/notes/nieve-json). Q8 and Q9 decisions are in the ship plan.
- The strings stack is not on `main`. Do not write rules about interpolation or string prefixes
  (`redundant_string_prefix` waits). Do not change the grammar.

## Scope
- A `nieve_lint` crate: rule trait with tier, category, default level and fix kind; a registry; the
  precedence order of the design (attribute, overrides, rules, categories, recommended, default).
- `nieve lint [paths] [--only <code>] [--skip <code>] [--tier <t>] [--format text|json]` producing the
  checker's diagnostics plus rule diagnostics; exit status from the effective levels. Fixes and
  `--write` are `lint/03` (next), but rules carry their `fix` kind now.
- First rules, file tier, written in Rust over the semantic model: `unused_import`, `unused_binding`,
  `unused_parameter`, `allow_without_effect`, `long_function` (option `max_statements`),
  `public_requires_explicit` (off by default; reports only until requirements exist, so it may be
  declared and disabled until `req/03`). Skip any rule whose data the semantic model does not expose
  and say so in the report.
- Config: read `lint` and `overrides` from `nieve_config`; unknown rule names are config errors with
  spans. Examples under `examples/lint/`, CLI tests, docs page and man entry, and a `nieve lint` step
  in `mise run lint` only if it passes on the repo.

## Out of scope
- Fixes (`lint/03`), rules written in Nieve (`lint/04`, `lint/05`), the project tier, LSP integration.

## Checks
- The merge gate; `rumdl check` on changed Markdown; `mise run render` if the command's usage changed.

## Done when
- A draft stack on `main`, gate green, `reports/010-lint-command.md` with the rule list and anything
  skipped.

## Review notes

Dec 13, 1:00 AM (planner): merged. The planner rebased it onto the new main (branches force-pushed with lease), ran the gate and merged it with `gh stack merge`. See LOG.md.
