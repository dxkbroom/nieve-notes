import { Marked, type Tokens } from 'marked'

/** Every markdown file under /content, bundled at build time as raw text. */
const files = import.meta.glob(['/content/**/*.md', '!/content/handoff/tmp/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export type Heading = { depth: number; text: string; id: string }

export type Note = {
  slug: string
  section: string
  title: string
  summary: string
  status: string
  updated: string
  order: number
  html: string
  headings: Heading[]
}

export const SECTIONS: { id: string; label: string; blurb: string }[] = [
  { id: 'research', label: 'Research', blurb: 'What the sources say, with citations.' },
  { id: 'design', label: 'Design', blurb: 'Proposals built on the research, pending review.' },
  { id: 'discussion', label: 'Discussion', blurb: 'Decisions, open questions and the running log.' },
  { id: 'handoff', label: 'Handoff', blurb: 'Planner and worker protocol: state, log, questions, notes.' },
  { id: 'handoff/tasks', label: 'Handoff: tasks', blurb: 'One brief per task, with a status line.' },
  { id: 'handoff/reports', label: 'Handoff: reports', blurb: 'The worker report for each task.' },
  { id: 'language', label: 'Language notes', blurb: 'Standalone reviews and syntax plans.' },
  { id: 'language/strings', label: 'Language: strings', blurb: 'String literals, interpolation, text types.' },
  { id: 'language/control-flow', label: 'Language: control flow', blurb: 'Match, patterns, loops, defer.' },
  { id: 'language/compile-time', label: 'Language: compile time', blurb: 'Compiler magic and user attributes.' },
  { id: 'language/library-methods', label: 'Language: library methods', blurb: 'Core library methods plan.' },
  { id: 'language/stack-plans', label: 'Language: stack plans', blurb: 'The eight enum, callable, method and error stacks.' },
]

/** Sections whose notes keep a short slug (the file name). Every other section uses its path. */
const SHORT_SLUG_SECTIONS = new Set(['research', 'design', 'discussion'])

/** The label of a section id, falling back to the id. */
export function sectionLabel(id: string): string {
  return SECTIONS.find((s) => s.id === id)?.label ?? id
}

function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(raw)
  if (!match) return { data: {}, body: raw }
  const data: Record<string, string> = {}
  for (const line of match[1].split('\n')) {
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
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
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

function render(body: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = []
  const marked = new Marked({ gfm: true })
  marked.use({
    renderer: {
      code(token) {
        return codePlaceholder(token)
      },
      heading(token) {
        const inner = this.parser.parseInline(token.tokens)
        const id = slugify(token.text)
        if (token.depth >= 2 && token.depth <= 3) headings.push({ depth: token.depth, text: token.text, id })
        return '<h' + token.depth + ' id="' + id + '"><a class="kb-anchor" href="#' + id + '">' + inner + '</a></h' + token.depth + '>'
      },
      link(token) {
        const inner = this.parser.parseInline(token.tokens)
        const external = /^https?:/.test(token.href)
        return '<a href="' + escapeHtml(token.href) + '"' + (external ? ' target="_blank" rel="noreferrer"' : '') + '>' + inner + '</a>'
      },
    },
  })
  return { html: marked.parse(body, { async: false }) as string, headings }
}

function load(): Note[] {
  return Object.entries(files)
    .map(([path, raw]) => {
      const { data, body } = parseFrontmatter(raw)
      const rel = path.replace(/^\/content\//, '').replace(/\.md$/, '')
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : 'meta'
      const base = rel.split('/').pop() ?? rel
      const slug = SHORT_SLUG_SECTIONS.has(dir) ? base : rel.replace(/\//g, '--').toLowerCase()
      const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim()
      const { html, headings } = render(body)
      return {
        slug,
        section: data.section ?? dir,
        title: data.title ?? heading ?? base,
        summary: data.summary ?? '',
        status: data.status ?? 'draft',
        updated: data.updated ?? '',
        order: Number(data.order ?? 99),
        html,
        headings,
      }
    })
    .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}

export const notes: Note[] = load()

export function noteBySlug(slug: string): Note | undefined {
  return notes.find((n) => n.slug === slug)
}

export function notesIn(section: string): Note[] {
  return notes.filter((n) => n.section === section)
}
