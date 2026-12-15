# Nieve notes

Planning notes, design docs, the planner and worker handoff, and the site that renders them.
It lives beside the Nieve repo (`../nieve`), not inside it. Everything under `content/` is MDX that
reads like plain markdown in a file, and the same files are served by the site.

## Layout

| Path | What |
| :--- | :--- |
| `content/research/`, `design/`, `discussion/` | The runtime knowledge base: research, proposals, decisions, status, ship plan. |
| `content/handoff/` | Planner and worker handoff: `STATE.mdx`, `PROTOCOL.mdx`, `LOG.mdx`, `QUESTIONS.mdx`, `tasks/`, `reports/`. `tmp/` holds logs and scripts and is not committed or served. |
| `content/language/` | Language design notes: `strings/`, `control-flow/`, `compile-time/`, `library-methods/`, `stack-plans/`, plus standalone reviews. |
| `archive/` | Finished scratch experiments, kept for reference, not served. |
| `src/`, `package.json`, … | The site (TanStack Start, Solid, Vite). |

Old paths still work through symlinks next to this folder: `../handoff`, `../runtime-kb`
and `../library-methods-plan`.

## Run

```sh
bun install
bun run dev        # http://localhost:4317
bun run check      # MDX compile + typecheck + Nieve fences + build
bun run lint       # MDX lint + oxlint
bun run preview    # serve the production build on port 4317
```

Relative imports in `src/`, `mdx/` and `scripts/` always carry their file extension
(`./slug.ts`, `~/lib/ui.ts`, `./kit/index.tsx`). Vite's config loader needs it, and oxlint's
`import/extensions` rule (see `.oxlintrc.json`) enforces it.

## Add a note

Drop an `.mdx` file anywhere under `content/`. Frontmatter is optional; without it the title is the
first heading. Sections are the folders under `content/`; `src/lib/nav.ts` decides how they group
into tabs. A `.md` file still compiles as MDX, but new notes use `.mdx`.

```mdx
---
title: My note
summary: One line for the index
status: draft
order: 50
updated: 2026-12-10
---
```

Because the body is MDX, `<` and `{` start JSX and expressions outside a fence. Backtick anything
that begins with `<` (`<-`, `<T>`) or contains `{`/`}`, and write HTML comments as `{/* ... */}`.
Fenced code is untouched. `content/handoff/PROTOCOL.mdx` repeats these rules for the other agent.

Fenced code renders with @pierre/diffs. A `compare` fence renders a split diff of two snippets
separated by a line that holds only `=====`:

````md
```compare old=lua_host.c new=nieve_host.rs lang=rust
first snippet
=====
second snippet
```
````

Use `title=name.ext` on a normal fence to set the file name shown in the header.
Nieve fences (`nieve`) are highlighted by `nieve-highlight`, which packages the Nieve
tree-sitter grammar and its Neovim highlight query. Diffs stay on Rust, because @pierre/diffs
only resolves bundled Shiki languages. Add `unchecked` to a fence that is proposed syntax or
pseudo-code; `bun run check:nieve` skips it.

For inline syntax highlighting in MDX, put a language hint inside the backticks, as in
`` `{lua} async.scope(fn)` `` or `` `{nieve} tasks { }` ``. The hint is hidden in the rendered note.
These spans follow the code theme and use the same language aliases as fenced snippets.

Mermaid fences render with [Pele](https://pele.run/), which draws from CSS variables so a diagram
follows the site palette without re-rendering.

### Source citations

Citations are explicit: set `nieve_revision` in frontmatter to the full commit SHA, then write
`:cite[docs/architecture.md:21-35]`. A citation can include its own revision as
`:cite[path/to/file.rs:10-20@<full-commit-sha>]`. Use that form in notes that mix repositories
or snapshots. Check the path and lines at the cited commit before publishing. A malformed citation
fails the build, so it cannot silently render as plain text.

To include a collapsible excerpt, put the exact cited text in a `source-preview` fence with
`source=path/to/file:10-20`. The same revision rules apply to previews.

## Stack

TanStack Start 2.0.0-rc.12 (Solid), Solid 2.0.5, Vite 8, Tailwind CSS 4, @subf/ui 0.3.0,
@pierre/diffs 1.7.3, Pele, unified/remark/rehype with `@mdx-js/mdx`, bun. The diffs agent skill is
installed in `.agents/skills/diffs`.

Every note is parsed once at build time (`mdx/`) for its metadata (title, summary, headings, search
text) and compiled by MDX for the page. The old second, regex-based renderer is gone.
