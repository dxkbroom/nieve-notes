import { Marked, Renderer, type MarkedExtension, type Tokens } from 'marked'
import type { Component } from 'solid-js'
import mdxSources from 'virtual:mdx-sources'
import { slugify } from './slug.ts'
import { figureHtml, figureOf, inlineSnippet } from './code-figure.ts'
import { REPO } from './status-data.ts'
import { sourceCitationHtml, sourcePreview } from './source-citation.ts'

/** Every markdown file under /content, bundled at build time as raw text. */
const files = import.meta.glob(['/content/**/*.md', '!/content/handoff/tmp/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

/** MDX pages: compiled components, and the same files as raw text for the title, headings and search. */
const mdxModules = import.meta.glob('/content/**/*.mdx', { eager: true, import: 'default' }) as Record<string, Note['Component']>
const mdxFiles: Record<string, string> = mdxSources

export type Heading = { depth: number; text: string; id: string }

export type Note = {
  slug: string
  /** Path under content/ without the extension, e.g. language/strings/00-overview. */
  path: string
  /** The directory the file sits in, e.g. language/strings. */
  section: string
  /** The site section (tab) the note belongs to. */
  tab: string
  /** Folders below the tab root, e.g. ['strings'] for language/strings/x.md. Research, design and discussion keep their own name. */
  folder: string[]
  file: string
  title: string
  /** A shorter title for the sidebar. */
  label: string
  summary: string
  status: string
  lane: string
  updated: string
  order: number
  words: number
  /** The page layout from the frontmatter: "wide" gives the page more room. */
  layout: string
  /** md pages are rendered from html; mdx pages from a compiled component. */
  kind: 'md' | 'mdx'
  html: string
  /** The compiled page, for mdx notes. */
  Component?: Component<{ components?: Record<string, unknown> }>
  /** The bullets under "At a glance", as inline html, for the home page card. */
  glance: string[]
  headings: Heading[]
  /** Plain lower-case body text, trimmed, for search. */
  text: string
}

/** Which site section a top-level content directory belongs to. */
const TAB_OF_DIR: Record<string, string> = {
  research: 'kb',
  design: 'kb',
  discussion: 'kb',
  language: 'language',
  handoff: 'handoff',
}

/** Sections whose notes keep a short slug (the file name). Every other section uses its path. */
const SHORT_SLUG_SECTIONS = new Set(['research', 'design', 'discussion'])

function slugFor(rel: string): string {
  const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : 'meta'
  const base = rel.split('/').pop() ?? rel
  return SHORT_SLUG_SECTIONS.has(dir) ? base : rel.replace(/\//g, '--').toLowerCase()
}

function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  // Handoff tasks start with bare "key: value" lines and no --- fences.
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(raw) ?? /^((?:[a-z_]+: ?[^\n]*\n)+)(?=\n)/.exec(raw)
  if (!match) return { data: {}, body: raw }
  const data: Record<string, string> = {}
  for (const line of match[1].trim().split('\n')) {
    const i = line.indexOf(':')
    if (i <= 0) continue
    data[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^"(.*)"$/, '$1')
  }
  return { data, body: raw.slice(match[0].length) }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Markdown inline syntax removed, whitespace collapsed. */
function plain(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseInfo(info: string): { lang: string; attrs: Record<string, string> } {
  const [lang = 'text', ...rest] = info.trim().split(/\s+/)
  const attrs: Record<string, string> = {}
  for (const part of rest) {
    const i = part.indexOf('=')
    if (i > 0) attrs[part.slice(0, i)] = part.slice(i + 1).replace(/^"(.*)"$/, '$1')
  }
  return { lang, attrs }
}

function codePlaceholder(token: Tokens.Code): string {
  const { lang, attrs } = parseInfo(token.lang ?? '')
  return figureHtml(figureOf(lang, attrs, token.text))
}

/** Resolve a relative path against the directory of a note, or undefined when it leaves content/. */
function joinPath(dir: string, href: string): string | undefined {
  const out = dir ? dir.split('/') : []
  for (const part of href.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (out.length === 0) return undefined
      out.pop()
    } else out.push(part)
  }
  return out.join('/')
}

/** Rewrite links between notes to site routes. Anything else is returned untouched. */
export function resolveHref(href: string, dir: string): { href: string; external: boolean } {
  const local = /^https?:\/\/localhost:4317(\/.*)$/.exec(href)
  if (local) return { href: local[1], external: false }
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return { href, external: /^https?:/.test(href) }
  const m = /^([^#?]+\.mdx?)(#.*)?$/.exec(href)
  if (!m || m[1].startsWith('/')) return { href, external: false }
  const rel = joinPath(dir, m[1])?.replace(/\.mdx?$/, '')
  if (rel && (('/content/' + rel + '.md') in files || ('/content/' + rel + '.mdx') in mdxFiles)) return { href: '/notes/' + slugFor(rel) + (m[2] ?? ''), external: false }
  return { href, external: false }
}

type RendererSet = NonNullable<MarkedExtension['renderer']>

/** Renderers every markdown pass shares: code placeholders and in-app links. */
function commonRenderer(dir: string): RendererSet {
  return {
    code(token) {
      return codePlaceholder(token)
    },
    table(token) {
      return '<div class="kb-table-scroll">' + Renderer.prototype.table.call(this, token) + '</div>'
    },
    codespan({ text }) {
      const snippet = inlineSnippet(text)
      if (!snippet) return false
      return '<code data-code-lang="' + snippet.lang + '">' + escapeHtml(snippet.text) + '</code>'
    },
    link(token) {
      const inner = this.parser.parseInline(token.tokens)
      const { href, external } = resolveHref(token.href, dir)
      return '<a href="' + escapeHtml(href) + '"' + (external ? ' target="_blank" rel="noreferrer"' : '') + '>' + inner + '</a>'
    },
  }
}

const COMMIT = /^(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,10}$/

/**
 * Tables whose cells hold citations such as architecture.md:10-11 are marked kb-cite-table.
 * Citation code spans get kb-cite so they never break mid-token; on narrow screens the table
 * is laid out as stacked rows (see app.css) instead of squeezing or clipping the chips.
 * Each cell gets data-label from its column header for that stacked layout.
 */
function citationBreaks(html: string): string {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (table: string, inner: string) => {
    if (!/<td[^>]*>[\s\S]*?(?:<code>|class="kb-source-cite")/.test(inner)) return table
    let cited = false
    const headers = [...(inner.match(/<th[^>]*>([\s\S]*?)<\/th>/g) ?? [])].map((th) =>
      th.replace(/<[^>]+>/g, '').trim().replace(/"/g, '&quot;'),
    )
    const body = inner.replace(/<tr>([\s\S]*?)<\/tr>/g, (row: string, cells: string) => {
      if (!/<td/.test(cells)) return row
      let i = 0
      return '<tr>' + cells.replace(/<td([^>]*)>([\s\S]*?)<\/td>/g, (_m, attrs: string, cell: string) => {
        const label = headers[i++]
        if (cell.includes('class="kb-source-cite"')) cited = true
        const marked = cell.replace(/<code>([^<]*)<\/code>/g, (code: string, text: string) => {
          if (!/\.[a-z]+[:\d]|:\d/.test(text)) return code
          cited = true
          return '<code class="kb-cite">' + text + '</code>'
        })
        return '<td' + attrs + (label ? ' data-label="' + label + '"' : '') + '>' + marked + '</td>'
      }) + '</tr>'
    })
    return cited ? '<table class="kb-cite-table">' + body + '</table>' : table
  })
}

/** Link PR numbers (#162) to the pull request and hash-like code spans to the commit, outside links, code blocks and headings. */
function linkRefs(html: string, revision?: string): string {
  const toks = html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []
  const out: string[] = []
  let a = 0
  let pre = 0
  let head = 0
  let typedCode = false
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t[0] === '<') {
      const m = t[1] === '!' ? null : /^<(\/?)([a-z][a-z0-9]*)/i.exec(t)
      if (m) {
        const d = m[1] ? -1 : 1
        const name = m[2].toLowerCase()
        if (name === 'code' && (d === -1 || t.startsWith('<code data-code-lang='))) typedCode = d === 1
        if (name === 'a') a += d
        else if (name === 'pre' || name === 'figure') pre += d
        else if (/^h[1-6]$/.test(name)) head += d
        else if (name === 'code' && d === 1 && !a && !pre && !head && toks[i + 2] === '</code>' && toks[i + 1][0] !== '<') {
          const value = toks[i + 1]
          const citation = sourceCitationHtml(value, revision)
          if (citation) {
            out.push(citation)
          } else if (COMMIT.test(value)) {
            out.push('<a href="' + REPO + '/commit/' + value + '" target="_blank" rel="noreferrer"><code>' + value + '</code></a>')
          } else {
            out.push(t)
            continue
          }
          i += 2
          continue
        }
      }
      out.push(t)
    } else if (a || pre || head || typedCode) out.push(t)
    else
      out.push(
        t.replace(
          /(^|[^\w&#/])#(\d{3})(?!\w)/g,
          (_m, lead: string, n: string) => lead + '<a href="' + REPO + '/pull/' + n + '" target="_blank" rel="noreferrer">#' + n + '</a>',
        ),
      )
  }
  return out.join('')
}

function render(body: string, dir: string, revision?: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = []
  const seen = new Map<string, number>()
  let seenTitle = false
  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      ...commonRenderer(dir),
      code(token) {
        const { lang, attrs } = parseInfo(token.lang ?? '')
        return (lang === 'source-preview' && attrs.source ? sourcePreview(token.text, attrs.source, revision) : undefined)
          ?? codePlaceholder(token)
      },
      heading(token) {
        // The page header already shows the title, so the first h1 is not repeated in the body.
        if (token.depth === 1 && !seenTitle) {
          seenTitle = true
          return ''
        }
        const inner = this.parser.parseInline(token.tokens)
        const base = slugify(token.text) || 'section'
        const n = seen.get(base) ?? 0
        seen.set(base, n + 1)
        const id = n === 0 ? base : base + '-' + n
        if (token.depth >= 2 && token.depth <= 3) headings.push({ depth: token.depth, text: plain(token.text), id })
        return '<h' + token.depth + ' id="' + id + '"><a class="kb-anchor" href="#' + id + '">' + inner + '</a></h' + token.depth + '>'
      },
    },
  })
  return { html: citationBreaks(linkRefs(marked.parse(body, { async: false }) as string, revision)), headings }
}

/** Body text with fenced code removed, as lines. */
function proseLines(body: string): string[] {
  const out: string[] = []
  let fence = false
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) {
      fence = !fence
      continue
    }
    if (!fence) out.push(line)
  }
  return out
}

/** The first prose paragraphs found from a line index until the next heading. */
function paragraphsFrom(lines: string[], start: number): string[] {
  const paras: string[] = []
  let cur: string[] = []
  const flush = () => {
    if (cur.length) paras.push(plain(cur.join(' ')))
    cur = []
  }
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]
    if (/^#{1,6}\s/.test(line)) {
      flush()
      if (paras.length) break
      continue
    }
    if (!line.trim()) flush()
    else if (/^\s*([>|]|[-*+]\s|\d+[.)]\s)/.test(line)) flush()
    else if (cur.length === 0 && /^\s/.test(line)) continue
    else cur.push(line.trim())
  }
  flush()
  return paras
}

/** Hand-written summaries for the handoff files, which carry no frontmatter and are written by other jobs. */
const SUMMARY_OVERRIDES: Record<string, string> = {
  'handoff/README': 'How the planner and the worker share work through this folder: the files, who writes what and how a task flows.',
  'handoff/STATE': 'The current picture from the planner: the plan, the repository, stack status, open PRs and what runs next.',
  'handoff/PROTOCOL': 'The rules both sides follow: task states, the merge gate, how drafts are opened and how reports are written.',
  'handoff/LOG': 'The running log of what the planner and the worker did.',
  'handoff/QUESTIONS': 'Questions the worker raised and the planner answers.',
  'handoff/STRINGS-NOTES': 'Notes for the strings worker about its worktree and what to read first.',
}

function deriveSummary(body: string): string {
  const lines = proseLines(body)
  const usable = (p: string) => p.length > 20 && !/^(Part of|Previous:|Next:|Status:|See |Back to )/i.test(p)
  const preferred = lines.findIndex((l) => /^##\s+(Goal|Result|Summary|TL;DR|Overview)\b/i.test(l))
  const h1 = lines.findIndex((l) => /^#\s/.test(l))
  const candidates = [
    ...(preferred >= 0 ? paragraphsFrom(lines, preferred) : []),
    ...paragraphsFrom(lines, h1 >= 0 ? h1 : 0),
  ].filter(usable)
  const first = candidates[0] ?? ''
  if (first.length <= 200) return first
  return first.slice(0, 200).replace(/\s+\S*$/, '') + '…'
}

/** A short sidebar label: drops the "Report for" prefix and "(as of ...)" suffix. */
function shortLabel(title: string): string {
  return title.replace(/^Report for\s+/i, 'Report ').replace(/\s*\(as of[^)]*\)\s*$/i, '').trim()
}

/** The lines of an MDX body that are prose: no import/export lines, no fenced code. */
function mdxProse(body: string): string[] {
  return proseLines(body).filter((l) => !/^(import|export)\s/.test(l))
}

/** Headings of an MDX page, found line by line, in the order the page shows them. <Entry> and <Question> count as headings too. */
function mdxHeadings(body: string): Heading[] {
  const out: Heading[] = []
  const seen = new Map<string, number>()
  let seenTitle = false
  const add = (depth: number, text: string) => {
    const base = slugify(text) || 'section'
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    if (depth >= 2 && depth <= 3) out.push({ depth, text, id: n === 0 ? base : base + '-' + n })
  }
  for (const line of mdxProse(body)) {
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line)
    if (h) {
      if (h[1].length === 1 && !seenTitle) seenTitle = true
      else add(h[1].length, plain(h[2]))
      continue
    }
    const tag = /^\s*<(Entry|Question)\b(.*)$/.exec(line)
    if (tag) {
      const attr = (name: string) => new RegExp('\\b' + name + '="([^"]*)"').exec(tag[2])?.[1] ?? ''
      if (tag[1] === 'Entry') add(2, [attr('date'), attr('title')].filter(Boolean).join(': '))
      else add(3, attr('title'))
    }
  }
  return out
}

/** Search text for an MDX page: prose plus the words in component attributes. */
function mdxText(body: string): string {
  const prose = mdxProse(body).join(' ')
  const attrs = [...body.matchAll(/\b(?:title|summary|label|hint|value|question|date|desc|kicker)="([^"]*)"/g)].map((m) => m[1]).join(' ')
  return (prose.replace(/<\/?[A-Za-z][^>]*>/g, ' ') + ' ' + attrs).replace(/\s+/g, ' ').toLowerCase().slice(0, 12000)
}

/** The bullets under "## At a glance", as inline html. */
function glanceOf(body: string, dir: string): string[] {
  const lines = body.split('\n')
  const at = lines.findIndex((l) => /^##\s+At a glance\s*$/i.test(l))
  if (at < 0) return []
  const bullets: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (/^##\s/.test(l)) break
    const m = /^- (.+)$/.exec(l)
    if (m) bullets.push(m[1])
  }
  const marked = new Marked({ gfm: true })
  marked.use({ renderer: commonRenderer(dir) })
  // The card on the home page is itself a link, so no nested anchors.
  return bullets.map((b) => (linkRefs(marked.parseInline(b, { async: false }) as string)).replace(/<a\b[^>]*>([\s\S]*?)<\/a>/g, '$1'))
}

function load(): Note[] {
  const sources: { path: string; raw: string; kind: 'md' | 'mdx' }[] = [
    ...Object.entries(files).map(([path, raw]) => ({ path, raw, kind: 'md' as const })),
    ...Object.entries(mdxFiles).map(([path, raw]) => ({ path, raw, kind: 'mdx' as const })),
  ]
  return sources
    .map(({ path, raw, kind }) => {
      const { data, body } = parseFrontmatter(raw)
      const rel = path.replace(/^\/content\//, '').replace(/\.mdx?$/, '')
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : 'meta'
      const base = rel.split('/').pop() ?? rel
      const top = rel.split('/')[0]
      const tab = TAB_OF_DIR[top] ?? 'other'
      const parts = rel.split('/').slice(0, -1)
      const folder = top === 'language' || top === 'handoff' ? parts.slice(1) : parts
      const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim()
      const mdDir = dir === 'meta' ? '' : dir
      const rendered = kind === 'md' ? render(body, mdDir, data.nieve_revision) : { html: '', headings: mdxHeadings(body) }
      const title = data.title ?? (heading ? plain(heading) : base)
      const text = kind === 'md' ? proseLines(body).join(' ').replace(/\s+/g, ' ').toLowerCase().slice(0, 12000) : mdxText(body)
      return {
        slug: slugFor(rel),
        path: rel,
        section: data.section ?? dir,
        tab,
        folder,
        file: base,
        title,
        label: data.label ?? shortLabel(title),
        summary: data.summary ?? SUMMARY_OVERRIDES[rel] ?? deriveSummary(kind === 'mdx' ? mdxProse(body).join('\n') : body),
        status: data.status ?? '',
        lane: data.lane ?? '',
        updated: data.updated ?? '',
        order: Number(data.order ?? 99),
        words: body.split(/\s+/).filter(Boolean).length,
        layout: data.layout ?? '',
        kind,
        html: rendered.html,
        Component: kind === 'mdx' ? mdxModules[path] : undefined,
        glance: glanceOf(body, mdDir),
        headings: rendered.headings,
        text,
      }
    })
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}

export const notes: Note[] = load()

export function noteBySlug(slug: string): Note | undefined {
  return notes.find((n) => n.slug === slug)
}
