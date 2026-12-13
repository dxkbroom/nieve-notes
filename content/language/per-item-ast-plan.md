# Plan: per-item syntax trees and per-signature body dependencies

## Goal

Make an edit cost about the size of the item it touches, not the size of the file or package.

Today a one-line edit in an 8,000-function file costs about 180 ms. A signature change re-checks
every body in the package (about 2,000 `infer_body` runs in the probe from #44). After this work:

- a body edit re-runs work only for that item and that file's diagnostics;
- a signature edit re-runs that item plus the bodies that actually use it;
- adding, removing or renaming an item re-runs that module's scope plus the bodies that referenced
  the changed name.

## Where things stand (after the session stack landed)

- Session > Workspace > Package > Module (file) is already in place, as salsa queries.
- Each file has a lossless incremental parse tree, and one owned AST for the whole file
  (`ast_file`).
- `item_tree` lists a file's declarations without bodies (#22).
- `function_signature`, `struct_data` (#23), `function_body` and `infer_body` (#24),
  `function_effects` with a cycle fixpoint (#26), and `file_model` / `file_diagnostics` (#40, #43)
  exist.
- Function IDs are interned from stable keys: module path + name + kind (#28).
- `resolve_body` reads the whole `PackageScope` by index (global families, operations, records,
  callable ids). That's the reason any scope change re-runs every body.
- `examples/` plus the ignored latency probes from #40 and #44 give the baselines.

## Target shape

```mermaid
graph TD
  S[Session] --> W[Workspace]
  W --> P[Package]
  P --> M["Module = one file"]
  M --> T["parse tree (lossless, incremental)"]
  T --> IT["item_tree: top-level items, no bodies"]
  IT --> I["item_ast(ItemId): this item's owned AST only"]
  I --> SIG["function_signature / struct_data / const_type"]
  I --> BODY["function_body(FunctionId)"]
  BODY --> INF["infer_body(FunctionId)"]
  INF --> MS["module_scope(ModuleId)"]
  INF --> SIG2["function_signature(callee)"]
  INF --> SD["struct_data(Struct)"]
  INF --> FE["function_effects(callee)"]
```

Rules that make it sound:

1. An item's AST is derived only from that item's text range and is compared by value. Unchanged
   items compare equal, so salsa stops there.
2. Spans inside an item AST are relative to the item's start. An `ItemSpanMap` (per file, cheap)
   converts them back to file offsets only when diagnostics or IDE results leave the analysis.
3. Signatures read only the signature part of an item, never its body.
4. Bodies never read a package-wide table. Every name lookup goes through `module_scope`, then the
   specific per-item query. Salsa records exactly those reads.
5. Overload sets and operator families come from a per-name query, `items_named(ModuleId, Name)` or
   similar, not from a global family table, so adding an unrelated overload doesn't invalidate
   everyone.

## PR stack

Use `gh stack`, push as drafts, never touch main. Every branch must pass `cargo fmt --check`,
`cargo clippy --locked --workspace --all-targets -- -D warnings`, `cargo test --workspace` and
`mise run nvim:test`. Correctness and performance are the goal, not byte-identical output; when
output changes, show before and after with the reason. Every incrementality claim gets a test using
salsa's event log, and every performance claim gets a probe number before and after.

1. **Baseline and harness.** Promote the #40/#44 probes into a `mise run bench:incremental` task
   with fixed scenarios: body edit, signature edit, add item, rename item, broken edit + repair, at
   500/2,000/8,000 functions. Add a helper that asserts which queries re-ran. No behavior change.
2. **Item-relative spans.** Introduce `ItemSpanMap` and item-relative offsets in the AST, converted
   back at the edges (diagnostics, IDE results, LSP). Output is identical. This is the riskiest
   mechanical change, so it goes alone.
3. **`item_ast(ItemId)`.** Build each top-level item's owned AST from its range in the parse tree.
   `ast_file` becomes a thin list of item IDs, or goes away. Test: editing inside one function
   re-runs `item_ast` for that item only, and every other item compares equal.
4. **Signatures and bodies read `item_ast`.** `function_signature`, `struct_data`, constant types
   and `function_body` read the item AST, not the file AST. Test: a body edit re-runs no signature
   query, and a signature edit re-runs only that signature.
5. **`module_scope(ModuleId)`.** Per-module names in scope, imports and re-exports, built from
   `item_tree` plus imports. `package_scope` becomes an aggregate for whatever still needs it. Test:
   a body edit doesn't re-run it; adding an item re-runs only that module's scope and its importers.
6. **Per-name lookups for overloads and operators.** Replace global families and callable-id
   indexes with per-name queries. Test: adding an unrelated overload doesn't re-run bodies that
   never use that name.
7. **Resolver rewrite: bodies read only what they name.** `resolve_body` / `infer_body` look up
   names through `module_scope`, then `function_signature`, `struct_data`, `function_effects` and
   the per-name queries. Delete the `PackageScope` index from the body path. Before switching, run
   the old and new resolvers side by side on the corpus snapshot from #37, then remove the old one
   in the same PR. Test: a signature edit re-runs only the callers' `infer_body`.
8. **Effects and diagnostics follow.** Make sure `function_effects` reads only callee signatures,
   callee effects and its own body, and that `file_diagnostics` reads only its file's items. Test:
   removing a throw re-runs that function, its callers whose effects change, and their files'
   diagnostics only.
9. **IDE queries on per-item results.** Hover, definition, completion and signature help read
   per-item results. References uses a per-name index instead of scanning every file model. Measure
   the first hover after an edit.
10. **Reparse fallback, revisited.** Today any edit that leaves a syntax error re-parses the whole
    file, which costs about 20 times a clean edit. With per-item ASTs, limit the fallback to the
    item or items whose range contains the error, keeping the guarantee that diagnostics don't
    depend on edit history. Prove it with the random-edit test from #29 (8 seeds, every example).
11. **Cleanup and docs.** Remove dead aggregates (`package_scope` uses that no longer matter,
    positional leftovers), check clones and `Arc` churn on hot paths, and update
    `docs/architecture.md` and `AGENTS.md` with the final query graph. Run `rumdl fmt` on any
    markdown touched.

## Success criteria (measured with step 1's harness)

| Scenario at 8,000 functions | Today | Target |
|---|---:|---:|
| Body edit + diagnostics | about 180 ms | under 10 ms |
| Signature edit, function with 3 callers | re-runs every body | re-runs 1 signature + 3 bodies |
| Add an unrelated item | re-runs every body | re-runs module scope only |
| Broken edit + repair | about 94 ms | close to a body edit |
| Cold check | about 270 ms | no regression beyond 10% |

All salsa event-log tests pass; the corpus snapshot from #37 is unchanged unless a PR explains why.

## Out of scope

- Function-type surface syntax and function value typing (deferred to their own stack).
- try/Report and the errors work (separate stack).
- Follow-on errors after a broken import (wait until attribute elements are introduced).
- A warm database for the rename check (the cold fork stays for now, about 20 ms).

## Rules for whoever implements this

- Work directly in the repo checkout; no cloud agents.
- PRs managed with `gh stack`, opened as drafts. Never mark ready, merge, or push to main; force-push
  only this stack's branches.
- Don't put personal names in code, docs, commits or PR descriptions.
- Each PR description says what changed, why, and the evidence (tests, event counts, probe numbers),
  including the reason behind any deviation from this plan.
