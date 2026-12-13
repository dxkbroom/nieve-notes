import { Marked, type MarkedExtension, type Tokens } from 'marked'
import { REPO } from './status-data'
import { parseInfo as parseUiInfo, parseUi, type Md } from './ui-parse'

/** Every markdown file under /content, bundled at build time as raw text. */
const files = import.meta.glob(['/content/**/*.md', '!/content/handoff/tmp/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export type Heading = { depth: number; text: string; id: string }

/** A page is a list of blocks: rendered markdown, or a Solid component with its data (see lib/ui-parse.ts). */
export type Block = { t: 'html'; html: string } | { t: 'ui'; name: string; attrs: Record<string, string>; data: unknown }

/** One dated log entry or one question card, with its own blocks. */
export type Section = { id: string; date: string; title: string; tag: string; answer: string; text: string; blocks: Block[] }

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
  /** The page layout from the frontmatter: wide, log or qa. */
  layout: string
  html: string
  blocks: Block[]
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

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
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

/** Fence languages mapped to what the highlighter knows. Nieve has no grammar yet. */
const LANG_ALIASES: Record<string, string> = { nieve: 'rust', nv: 'rust', text: 'text', txt: 'text' }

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
  if (lang === 'compare') {
    // Two snippets separated by a line containing only "=====".
    const [before = '', after = ''] = token.text.split(/^=====\s*$/m)
    const oldName = attrs.old ?? 'before.txt'
    const newName = attrs.new ?? 'after.txt'
    return (
      '<figure class="kb-code" data-kind="diff"' +
      ' data-old-name="' + escapeHtml(oldName) + '" data-new-name="' + escapeHtml(newName) + '"' +
      ' data-lang="' + escapeHtml(LANG_ALIASES[attrs.lang ?? ''] ?? attrs.lang ?? '') + '"' +
      ' data-old="' + encodeURIComponent(before.replace(/^\n/, '')) + '"' +
      ' data-new="' + encodeURIComponent(after.replace(/^\n/, '')) + '">' +
      '<div class="kb-code-fallback grid gap-2 md:grid-cols-2">' +
      '<pre><code>' + escapeHtml(before) + '</code></pre><pre><code>' + escapeHtml(after) + '</code></pre></div>' +
      '</figure>'
    )
  }
  const name = attrs.title ?? attrs.file ?? 'snippet.' + (lang === 'nieve' ? 'nv' : lang)
  return (
    '<figure class="kb-code" data-kind="file"' +
    ' data-name="' + escapeHtml(name) + '"' +
    ' data-lang="' + escapeHtml(LANG_ALIASES[lang] ?? lang) + '"' +
    ' data-src="' + encodeURIComponent(token.text) + '">' +
    '<pre class="kb-code-fallback"><code>' + escapeHtml(token.text) + '</code></pre>' +
    '</figure>'
  )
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
function resolveHref(href: string, dir: string): { href: string; external: boolean } {
  const local = /^https?:\/\/localhost:4317(\/.*)$/.exec(href)
  if (local) return { href: local[1], external: false }
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return { href, external: /^https?:/.test(href) }
  const m = /^([^#?]+\.md)(#.*)?$/.exec(href)
  if (!m || m[1].startsWith('/')) return { href, external: false }
  const rel = joinPath(dir, m[1])?.replace(/\.md$/, '')
  if (rel && ('/content/' + rel + '.md') in files) return { href: '/notes/' + slugFor(rel) + (m[2] ?? ''), external: false }
  return { href, external: false }
}

type RendererSet = NonNullable<MarkedExtension['renderer']>

/** Renderers every markdown pass shares: code placeholders and in-app links. */
function commonRenderer(dir: string): RendererSet {
  return {
    code(token) {
      return codePlaceholder(token)
    },
    link(token) {
      const inner = this.parser.parseInline(token.tokens)
      const { href, external } = resolveHref(token.href, dir)
      return '<a href="' + escapeHtml(href) + '"' + (external ? ' target="_blank" rel="noreferrer"' : '') + '>' + inner + '</a>'
    },
  }
}

const COMMIT = /^(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,10}$/

/** Link PR numbers (#162) to the pull request and hash-like code spans to the commit, outside links, code blocks and headings. */
function linkRefs(html: string): string {
  const toks = html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []
  const out: string[] = []
  let a = 0
  let pre = 0
  let head = 0
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t[0] === '<') {
      const m = t[1] === '!' ? null : /^<(\/?)([a-z][a-z0-9]*)/i.exec(t)
      if (m) {
        const d = m[1] ? -1 : 1
        const name = m[2].toLowerCase()
        if (name === 'a') a += d
        else if (name === 'pre' || name === 'figure') pre += d
        else if (/^h[1-6]$/.test(name)) head += d
        else if (name === 'code' && d === 1 && !a && !pre && !head && toks[i + 2] === '</code>' && COMMIT.test(toks[i + 1] ?? '')) {
          const sha = toks[i + 1]
          out.push('<a href="' + REPO + '/commit/' + sha + '" target="_blank" rel="noreferrer"><code>' + sha + '</code></a>')
          i += 2
          continue
        }
      }
      out.push(t)
    } else if (a || pre || head) out.push(t)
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

type UiBlock = Extract<Block, { t: 'ui' }>

function splitBlocks(html: string, ui: UiBlock[]): Block[] {
  const parts = html.split(/<!--kb-ui:(\d+)-->/)
  const out: Block[] = []
  parts.forEach((p, i) => {
    if (i % 2) out.push(ui[Number(p)])
    else if (p.trim()) out.push({ t: 'html', html: p })
  })
  return out
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
const textOf = (html: string) => decode(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())

function makeSection(piece: string, ui: UiBlock[], variant: 'log' | 'cards'): Section {
  const m = /^<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/.exec(piece)!
  const heading = textOf(m[3])
  let rest = piece.slice(m[0].length)
  let date = ''
  let title = heading
  let tag = ''
  let answer = ''
  if (variant === 'log') {
    const d = /^(\d{4}-\d\d-\d\d[^:]*?):\s+(.+)$/.exec(heading)
    if (d) {
      date = d[1]
      title = d[2].charAt(0).toUpperCase() + d[2].slice(1)
    }
    rest = rest.replace(/<p><strong>([A-Z][a-z]{2,10})\.<\/strong>/g, '<p class="kb-lbl"><strong>$1</strong>')
  } else {
    const a = /^\s*<p><strong>(Answered|Deferred|Open|Accepted)\b[:.]?\s*([^<]*)<\/strong>/.exec(rest)
    if (a) {
      tag = a[1]
      answer = a[2].replace(/\.$/, '').trim()
    }
  }
  return { id: m[2], date, title, tag, answer, text: textOf(piece).toLowerCase(), blocks: splitBlocks(rest, ui) }
}

/** Turn the h2 sections of a log page, or the runs of h3 sections of a question page, into one sections block. */
function sectioned(html: string, ui: UiBlock[], layout: string): string {
  if (layout !== 'log' && layout !== 'qa') return html
  const variant = layout === 'log' ? 'log' : 'cards'
  const level = layout === 'log' ? '2' : '3'
  const pieces = html.split(layout === 'log' ? /(?=<h2 id=")/ : /(?=<h[23] id=")/)
  const out: string[] = []
  let run: string[] = []
  const flush = () => {
    if (!run.length) return
    ui.push({ t: 'ui', name: 'sections', attrs: { variant }, data: { variant, items: run.map((p) => makeSection(p, ui, variant)) } })
    out.push('<!--kb-ui:' + (ui.length - 1) + '-->')
    run = []
  }
  for (const p of pieces) {
    if (p.startsWith('<h' + level + ' ')) run.push(p)
    else {
      // An h2 ends a run of h3 sections; a log keeps its own h2 pieces together.
      flush()
      out.push(p)
    }
  }
  flush()
  return out.join('')
}

function render(body: string, dir: string, layout: string): { html: string; blocks: Block[]; headings: Heading[]; uiText: string } {
  const headings: Heading[] = []
  const seen = new Map<string, number>()
  let seenTitle = false
  const ui: UiBlock[] = []
  const uiText: string[] = []

  const nested = (parse: (m: Marked) => string) => {
    const m = new Marked({ gfm: true })
    m.use({ renderer: commonRenderer(dir) })
    return linkRefs(parse(m))
  }
  const md: Md = {
    inline: (s) => nested((m) => m.parseInline(s, { async: false }) as string),
    block: (s) => nested((m) => m.parse(s, { async: false }) as string),
    href: (h) => resolveHref(h, dir).href,
  }

  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      ...commonRenderer(dir),
      code(token) {
        const spec = parseUiInfo(token.lang ?? '')
        if (!spec) return codePlaceholder(token)
        uiText.push(token.text)
        ui.push({ t: 'ui', name: spec.name, attrs: spec.attrs, data: parseUi(spec, token.text, md) })
        return '<!--kb-ui:' + (ui.length - 1) + '-->'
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
  const html = linkRefs(marked.parse(body, { async: false }) as string)
  const blocks = splitBlocks(sectioned(html, ui, layout), ui)
  return { html, blocks, headings, uiText: uiText.join(' ').replace(/^[a-z-]+:[ \t]*/gm, '') }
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
  'handoff/README': 'How the planner and the Cursor worker share work through this folder: the files, who writes what and how a task flows.',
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

function load(): Note[] {
  return Object.entries(files)
    .map(([path, raw]) => {
      const { data, body } = parseFrontmatter(raw)
      const rel = path.replace(/^\/content\//, '').replace(/\.md$/, '')
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : 'meta'
      const base = rel.split('/').pop() ?? rel
      const top = rel.split('/')[0]
      const tab = TAB_OF_DIR[top] ?? 'other'
      const parts = rel.split('/').slice(0, -1)
      const folder = top === 'language' || top === 'handoff' ? parts.slice(1) : parts
      const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim()
      const layout = data.layout ?? ''
      const { html, blocks, headings, uiText } = render(body, dir === 'meta' ? '' : dir, layout)
      const title = data.title ?? (heading ? plain(heading) : base)
      const text = (proseLines(body).join(' ') + ' ' + uiText).replace(/\s+/g, ' ').toLowerCase().slice(0, 12000)
      return {
        slug: slugFor(rel),
        path: rel,
        section: data.section ?? dir,
        tab,
        folder,
        file: base,
        title,
        label: data.label ?? shortLabel(title),
        summary: data.summary ?? SUMMARY_OVERRIDES[rel] ?? deriveSummary(body),
        status: data.status ?? '',
        lane: data.lane ?? '',
        updated: data.updated ?? '',
        order: Number(data.order ?? 99),
        words: body.split(/\s+/).filter(Boolean).length,
        layout,
        html,
        blocks,
        headings,
        text,
      }
    })
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}

export const notes: Note[] = load()

export function noteBySlug(slug: string): Note | undefined {
  return notes.find((n) => n.slug === slug)
}

