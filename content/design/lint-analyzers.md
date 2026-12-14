---
title: Lint and analyzers
summary: Proposal for nieve lint, separate from nieve check. Biome-style rule configuration in nieve.jsonc, oxc-style categories, Mago-inspired analysis as a project tier rather than a third command, lint rules written in Nieve with typed options and fixes, a worked rule from the editor example, and the verdict on splitting check, lint and analyze.
status: proposal
order: 60
updated: 2026-12-10
---

> **Status.** A proposal, pending review. Sources: Biome at `caaa90bc` (`biome_configuration`,
> `biome_analyze`, GritQL plugins), oxc at `b54b83c5` (`oxc_linter` categories, `.oxlintrc.json`,
> JS plugins), Mago at `d7eccc0` (linter, analyzer and extension docs, `mago.toml`), and Nieve's
> own `docs/reference/syntax/lint.md` (`lint::allow/warn/deny`, `diagnostic` declarations).

## What Nieve has now

- Every checker report has a code (`nv::semantic::constant_name`) and a default level. `.Error`
  codes are language errors; `.Allow`, `.Warn` and `.Deny` codes are lints.
- `#[lint::allow(code, reason: …)]`, `#[lint::warn]` and `#[lint::deny]` change a lint's level on a
  declaration, a statement or a module; the innermost wins, and `allow` needs a reason.
- `pub diagnostic name;` with `#[diagnostic::level(..)]` declares a code. A package may declare
  its own, but only the bundled package's codes are reported or accepted as a `LintRef`.
- No `nieve lint`, no configuration file, no way to run a rule that isn't in the checker.

## What the three tools do

| | Biome | oxc (oxlint) | Mago |
| --- | --- | --- | --- |
| Commands | `lint`, `format`, `check` (both plus assists) | `oxlint`, `oxfmt` | `lint`, `analyze`, `fmt`, plus `lint -s` (semantics only) |
| Rule organisation | groups (`correctness`, `suspicious`, `style`, `complexity`, `performance`, `security`, `a11y`, `nursery`) and `recommended` | plugins (`typescript`, `unicorn`, `react`…) and categories (`correctness`, `suspicious`, `pedantic`, `perf`, `style`, `restriction`, `nursery`) | flat rule names, integrations (Symfony, Laravel, PHPUnit…) as rule sets |
| Per-rule config | `"off"\|"on"\|"info"\|"warn"\|"error"` or `{ "level", "fix", "options" }` (`RuleConfiguration::{Plain, WithOptions}`) | `"error"` or `["error", { …options }]` | `{ enabled, level, threshold…, exclude }` |
| Fix safety | `FixKind::{None, Safe, Unsafe}`, `--write` / `--unsafe` | `--fix`, `--fix-suggestions`, `--fix-dangerously` | `--fix`, unsafe behind flags |
| Overrides | `overrides[].includes` | `overrides[].files` | per-rule `exclude` |
| Custom rules | GritQL `.grit` patterns with `register_diagnostic` | ESLint-compatible JS plugins (`jsPlugins`) in process | PHP extensions in worker processes, one request per file |
| Types in rules | from the module graph and type info | separate opt-in type-aware mode | linter rules see syntax only; analyzer plugins see types |

Two lessons matter most:

- **Mago splits lint and analyze because its linter has no types.** PHP code has no checker in
  front of it, so Mago's analyzer *is* the type checker, and its linter is the cheap syntax-only
  pass. Nieve already has the type checker: it is `nieve check`.
- **Biome's per-rule shape is the one to copy**: a level string for the common case, an object
  with `level`, `fix` and `options` when a rule needs settings, and a schema for each rule's
  options so the editor completes them.

## Verdict: check, lint, and no separate analyze

**Two commands, with lint a superset of check; analysis is a tier of lint rules, not a third
command.**

| Command | What it does | Fails on | When it runs |
| --- | --- | --- | --- |
| `nieve check` | Parse, resolve, types, effects, requirements, contracts; the compiler's own lints (`nv::semantic::*`) at their levels. The same as today. | errors and `deny` lints | every edit in the LSP, before `nieve run` |
| `nieve lint` | Everything `check` does, then the lint rules: bundled `nv::lint::*` rules and rules written in Nieve, at three tiers (below). `--write` applies fixes. | errors, and lints at `error` | in the editor (syntax and file tiers), on save, in CI |
| `nieve fmt` | Formatting only. Not a diagnostic. | `--check` with differences | on save, in CI ([Formatter](/notes/formatter)) |

Rules declare a **tier**, which is what Mago's analyzer and oxc's type-aware mode really are:

| Tier | A rule sees | Cost | Examples |
| --- | --- | --- | --- |
| `syntax` | one file's tree, literal text, comments | per keystroke | redundant `String "…"` prefix, `#[lint::allow]` without a reason, the editor's keymap lhs rule (syntax half) |
| `file` | one file after checking: resolved names, types, inferred effects and requirements | per check | `public_requires_explicit`, a call to a deprecated overload, `try` around a call that can't throw |
| `project` | the whole workspace's semantic database | on save / in CI | unused `pub` declarations, layering (`core::**` must not import `app::**`), "nothing in `ui::` may suspend", "only `infra::` may require `filesystem`" |

Why not three commands:

- **One pipeline, one cache.** `check` and `lint` share the Salsa database; `lint` only adds rule
  queries on top. A separate `analyze` would either redo the same semantic pass or be a flag on
  `lint` anyway.
- **One configuration shape and one suppression mechanism.** `lint::allow` already covers compiler
  lints and would cover rule lints the same way.
- **Clear editor behaviour.** The LSP runs check plus the `syntax` and `file` tiers live, and the
  `project` tier on save. Users never wonder which command a diagnostic came from: its code says
  (`nv::semantic::…`, `nv::lint::…`, `editor::keymap_lhs`).

What the split costs, honestly:

- `nieve lint` is slower than `check`; CI that only wants correctness keeps calling `check`.
- A team that wants Mago's "fact-check" separately can still run `nieve lint --tier project`,
  which is the same thing as a separate command, without a second configuration.
- Moving a rule from lint into the checker (or back) changes its code prefix. The rule's
  `diagnostic` declaration keeps an `#[diagnostic::alias(..)]` so old suppressions keep working.

Why keep `check` and `lint` apart at all, instead of one command:

- `check` is what the compiler guarantees and what `nieve run` requires; lint rules are opinions,
  some with false positives, and they run code from plugins. Keeping them out of `check` means a
  plugin can never block a script from running, and the checker's output stays stable across
  rule updates. This is the rustc/clippy split, and it's the part of Mago's split that carries
  over.

## Configuring rules in nieve.jsonc

```jsonc title=nieve.jsonc
{
  "$schema": "./.nieve/schema.json",
  "lint": {
    "plugins": ["lint/"],
    "categories": { "correctness": "error", "suspicious": "warn", "pedantic": "off" },
    "rules": {
      "recommended": true,
      "nv": {
        "redundant_string_prefix": "warn",
        "long_function": { "level": "warn", "options": { "max_statements": 60 } },
        "public_requires_explicit": { "level": "error", "fix": "unsafe" }
      },
      "editor": {
        "recommended": true,
        "keymap_lhs": {
          "level": "error",
          "fix": "safe",
          "options": { "require_leader": true, "allow_without_leader": ["<c-s>", "<tab>"] }
        }
      }
    }
  },
  "overrides": [
    { "include": ["samples/**"], "lint": { "rules": { "editor": { "keymap_lhs": "warn" } } } }
  ]
}
```

- **Groups are package namespaces**: `nv` for bundled rules, a plugin's own group (`editor`) for
  its rules. A rule's full code is `<group>::<rule>`, the same as a `LintRef`.
- **Categories are tags** (oxc's set): a rule has one category, and `categories` sets the level of
  every rule in it at once. `recommended` enables the rules each group marks recommended.
- **Levels**: `"off"`, `"info"`, `"warn"`, `"error"`, mapped to `diagnostic::Level` (`.Allow`,
  information, `.Warn`, `.Deny`). `.Error` stays reserved for language errors.
- **`fix`**: `"none"`, `"safe"` or `"unsafe"`, the most a rule's fixes may do under
  `nieve lint --write` (Biome's per-rule `fix`).
- **Precedence, strongest first**: an in-source `#[lint::…]` attribute (innermost), then
  `overrides` in order, then `rules`, then `categories`, then `recommended`, then the rule's
  declared default.
- **Plugin rule codes become valid `LintRef`s** once the plugin is loaded, which lifts today's
  "only bundled codes" limit for packages that are registered as lint plugins.
- **CLI**: `nieve lint [paths] --write [--unsafe] --only <code> --skip <code> --tier <t>
  --format text|json|sarif`, `nieve lint --explain <code>` (reads the rule's `meta::doc`, like
  `nieve docs`), `nieve lint --list-rules`.

## Rules written in Nieve

A rule is an ordinary function plus three declarations: its `diagnostic` (code, docs, default
level), an options struct, and a `#[lint::rule]` annotation that says what it visits.

```nieve title=lint/redundant_prefix.nv unchecked
#![scope::import(nv::lint, types: [Node, Reporter, Fix, Edit])]

#[meta::doc(#:md("`String \"…\"` is the same as `\"…\"`: a quoted literal is already a String."))]
#[diagnostic::level(.Warn)]
#[lint::category(.Style)]
pub diagnostic redundant_string_prefix;

#[lint::rule(redundant_string_prefix, tier: .Syntax, syntax: [.PrefixedString])]
pub function redundant_string_prefix_rule(_ node: Node, into var out: Reporter) {
    let .Some(prefix) = node.child(field: "prefix") else { return; };
    if not(equals(prefix.text(), "String")) { return; };
    report(
        into: &out,
        at: prefix.span(),
        message: "a quoted literal is already a String",
        fix: Fix(message: "Remove the prefix", edits: [Edit(span: prefix.span_with_trailing_space(), replacement: "")]),
    );
}
```

**What a rule receives.**

- **Visits are declared, not discovered**: `syntax: [..]` lists node kinds, `calls: [..]` lists
  `CallableRef`s (resolved, so an aliased import or a qualified call still matches),
  `declarations: [.Function, ..]`, `types: [TypeRef]`. The linter checks once per file whether
  anything matches and skips the rule otherwise (Mago's `NodeKind` filter).
- **A read-only view**: `Node` with kind, span, text, fields and children for the `syntax` tier;
  semantic queries for the `file` tier (`ctx.type_of(expr)`, `ctx.resolve(name)`,
  `ctx.effects_of(callable)`, `ctx.requires_of(callable)`, string literal arguments decoded); the
  workspace index (declarations, references, imports) for the `project` tier.
- **Options** are a struct parameter, decoded from `nieve.jsonc` and schema-projected
  ([nieve.jsonc](/notes/nieve-json#the-schema-and-renderschema)).
- **State**: a `var` struct parameter lives for one file (or one workspace run for the `project`
  tier); an optional `#[lint::finish]` function reports what needs the whole file.
- **Reporting**: `report(into: &out, at: span, message: …, fix: …)`. A fix is a list of edits
  plus a message and its applicability (`.Safe` or `.Unsafe`). The LSP turns fixes into code
  actions; `--write` applies them and re-lints until stable (at most ten passes, as oxc and ESLint
  do).

**How it runs.**

- Rules are pure: **no grants and no suspension**. They run in a sandbox with a fuel budget per
  file, like compile-time evaluation. A rule from a dependency can't read files or the network,
  so enabling a plugin is not a trust decision, unlike ESLint or Mago extensions, which run
  arbitrary code.
- Until FuseVM lowering exists, rules can run on the compile-time evaluator, which already has
  fuel and depth limits and no host calls, if it covers the operations a rule uses (loops,
  `Vec`, string helpers). Otherwise rules wait for the runtime; the API doesn't change.
- One evaluation per file per rule set, not per node (Mago's batching), and files in parallel,
  each worker with its own VM.
- **Testing**: `#[test]` functions call `lint::test::run(rule, source: "…")` and compare reports
  and fixed output, with snapshots.

**Where rules live.** In a package's `lint/` directory or any module named in `lint.plugins`. A
package can export rules for others (a `postgres` package shipping rules for its `Sql` literals,
next to the language service `docs/tooling.md` sketches).

## Worked example: the editor's keymap lhs rule

The editor example has a rule written this way, in
`rune-editor/lint/keymap_lhs.nv`. "lhs" is Neovim's term: in `vim.keymap.set(mode, lhs, rhs)` the
lhs is the keys. In the editor's config, that's the `keys:` string of `editor::api::map`:

```nieve title=config/init.nv
map(mode: "normal", keys: "<leader>w", command: "w");
map(mode: "normal", keys: "<C-s>", command: "w");      // never fires: the editor sends "<c-s>"
```

The editor turns key presses into lowercase tokens (`<c-s>`, `<cr>`, `<space>`) and compares
mappings as plain strings, so a mapping spelled `<C-s>`, `<Enter>` or `<leader` checks fine and
never fires. The rule reports unknown key names with a safe fix to the editor's spelling, an
unclosed `<`, the same lhs mapped twice in one mode, and (as an option) normal-mode mappings that
don't start with `<leader>`:

```nieve title=rune-editor/lint/keymap_lhs.nv
#[rule("keymap_lhs", group: "editor", calls: [map])]
pub function keymap_lhs(
    _ call: CallSite,
    options: KeymapLhsOptions,
    var state: KeymapLhsState,
    into var out: Reporter
) -> Unit {
    let .Some(keys) = string_argument(call, label: "keys") else {
        return;
    };
    let mode = string_argument(call, label: "mode").map({ $0.text }).unwrap_or("normal");
    // … tokenize, compare each <key> with the editor's spelling, collect the canonical lhs …
    if changed {
        report(
            into: &out,
            at: keys.inner,
            message: concat(concat("the editor spells this lhs \"", canonical), "\"; as written it never matches"),
            fix: Fix(message: concat("Write ", canonical), edits: [Edit(span: keys.inner, replacement: canonical)]),
        );
    };
    // … require_leader option, duplicate lhs per mode via state.seen …
}
```

It checks today with `nieve check lint/keymap_lhs.nv --host host/editor --host host/lint`: the lint
API is declared as a host package (`host/lint/api.nv`), the `calls: [map]` argument resolves
against the editor's host package (a typo there is `nv::annotation::invalid_reference`), and the
body type-checks. Two things in it are stand-ins: the attribute is `rule` from that host package
instead of a bundled `lint::rule`, and `characters`, `lowercase` and `byte_length` are host
helpers until the library methods batch gives `String` those methods.

## The bundled rule set, first batch

| Rule | Tier | Category | Fix |
| --- | --- | --- | --- |
| `redundant_string_prefix` | syntax | style | safe |
| `allow_without_effect` (a `lint::allow` that silences nothing) | file | suspicious | safe (remove) |
| `needless_try` (`try` around a call that can't throw) | file | suspicious | unsafe |
| `unused_import`, `unused_binding`, `unused_parameter` | file | correctness | safe / none |
| `public_requires_explicit`, `public_throws_explicit` | file | pedantic | unsafe (write the inferred clause) |
| `long_function` (options: `max_statements`) | syntax | pedantic | none |
| `unused_pub` | project | suspicious | none |
| `layers` (options: `from`, `deny`) | project | restriction | none |
| `effect_policy` (options: module glob, forbidden effects or requirements) | project | restriction | none |

The last three are the Mago-style analysis, expressed as rules with options.

## Implementation stack

| PR | Scope |
| --- | --- |
| `lint/01-config` | `nieve.jsonc` loading, merging and overrides; `schema config`; `render:schema` task |
| `lint/02-command` | `nieve lint` running check plus bundled rules in Rust; levels, categories, `--format json` |
| `lint/03-fixes` | fixes, `--write`, LSP code actions, fix loop |
| `lint/04-nieve-api` | bundled `nv::lint` module: `rule` attribute, `Node`, `Reporter`, `Fix`; package diagnostics become reportable |
| `lint/05-nieve-rules` | running Nieve rules (compile-time evaluator first), `schema rules`, `lint::test` |
| `lint/06-project-tier` | workspace index queries; `unused_pub`, `layers`, `effect_policy` |

