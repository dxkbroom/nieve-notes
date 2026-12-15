/**
 * Rehype plugin for the MDX pipeline. It works on the hast tree, so no HTML is parsed back:
 *  - fenced code becomes the figure placeholders that lib/code.ts mounts,
 *  - tables get a scroll wrapper, per-cell `data-label` and the citation-table class,
 *  - code spans get language hints and commit links, prose gets PR links,
 *  - links between notes become site routes,
 *  - headings get their anchor.
 * Heading ids come from remark-kb, which also collects them for the sidebar.
 */
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { relative, sep } from 'node:path'
import { parseCitation, isCommitHash } from '../src/lib/citation.ts'
import { figureHast, figureOf, inlineSnippet } from '../src/lib/code-figure.ts'
import { sourcePreviewHast } from '../src/lib/source-citation.ts'
import { REPO } from '../src/lib/status-data.ts'
import { slugFor } from './content-model.ts'

type Node = {
  type: string
  tagName?: string
  name?: string
  value?: string
  properties?: Record<string, unknown>
  children?: Node[]
  attributes?: { type: string; name: string; value?: unknown }[]
  data?: { meta?: string | null }
}

const CONTENT = fileURLToPath(new URL('../content', import.meta.url))

const el = (tagName: string, properties: Record<string, unknown>, children: Node[] = []): Node => ({ type: 'element', tagName, properties, children })
const txt = (value: string): Node => ({ type: 'text', value })

const textOf = (n: Node): string => (n.type === 'text' ? (n.value ?? '') : (n.children ?? []).map(textOf).join(''))

/** Every note path under content/, without the extension, so links to missing notes stay untouched. */
function notePaths(): Set<string> {
  const out = new Set<string>()
  for (const rel of readdirSync(CONTENT, { recursive: true, encoding: 'utf8' })) {
    if (rel.endsWith('.md') || rel.endsWith('.mdx')) out.add(rel.replace(/\.mdx?$/, '').split(sep).join('/'))
  }
  return out
}

/** Fence attributes such as title="two words" old=a.rs, respecting quotes. */
function metaAttrs(meta: string): Record<string, string> {
  const out: Record<string, string> = {}
  let i = 0
  while (i < meta.length) {
    while (meta[i] === ' ') i++
    const start = i
    while (i < meta.length && meta[i] !== '=' && meta[i] !== ' ') i++
    const key = meta.slice(start, i)
    if (!key) {
      i++
      continue
    }
    if (meta[i] !== '=') {
      out[key] = ''
      continue
    }
    i++
    if (meta[i] === '"') {
      const end = meta.indexOf('"', i + 1)
      out[key] = meta.slice(i + 1, end < 0 ? meta.length : end)
      i = end < 0 ? meta.length : end + 1
    } else {
      const from = i
      while (i < meta.length && meta[i] !== ' ') i++
      out[key] = meta.slice(from, i)
    }
  }
  return out
}

const isWordChar = (c: string) =>
  c !== undefined && ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '_')

/** #162 in prose becomes a link to the pull request. */
function prLinks(value: string): Node[] {
  const out: Node[] = []
  let last = 0
  let i = 0
  while (i < value.length) {
    if (value[i] !== '#' || isWordChar(value[i - 1]) || value[i - 1] === '&' || value[i - 1] === '#') {
      i++
      continue
    }
    const digits = value.slice(i + 1, i + 4)
    if (digits.length !== 3 || ![...digits].every((c) => c >= '0' && c <= '9') || isWordChar(value[i + 4])) {
      i++
      continue
    }
    if (i > last) out.push(txt(value.slice(last, i)))
    out.push(el('a', { href: REPO + '/pull/' + digits, target: '_blank', rel: ['noreferrer'] }, [txt('#' + digits)]))
    i += 4
    last = i
  }
  if (last < value.length) out.push(txt(value.slice(last)))
  return out
}

/** Rewrite a link to another note as its route; external links get target and rel. */
function resolveHref(href: string, dir: string, known: Set<string>): { href: string; external: boolean } {
  if (!href) return { href, external: false }
  // Links copied out of a running dev server point at the same site, not at a foreign origin.
  for (const origin of ['http://localhost:4317', 'https://localhost:4317']) {
    if (href === origin) return { href: '/', external: false }
    if (href.startsWith(origin + '/')) return { href: href.slice(origin.length), external: false }
  }
  const colon = href.indexOf(':')
  const slash = href.indexOf('/')
  if (colon > 0 && (slash < 0 || colon < slash)) {
    const scheme = href.slice(0, colon)
    const valid = [...scheme].every((c, i) => isWordChar(c) || c === '+' || c === '.' || c === '-' || (i === 0 && c >= 'a' && c <= 'z'))
    if (valid) return { href, external: scheme === 'http' || scheme === 'https' }
  }
  if (href.startsWith('//')) return { href, external: true }
  const hashAt = href.indexOf('#')
  const suffix = hashAt >= 0 ? href.slice(hashAt) : ''
  let base = hashAt >= 0 ? href.slice(0, hashAt) : href
  const queryAt = base.indexOf('?')
  if (queryAt >= 0) base = base.slice(0, queryAt)
  if (base.startsWith('/') || !(base.endsWith('.md') || base.endsWith('.mdx'))) return { href, external: false }
  const target = base.endsWith('.mdx') ? base.slice(0, -4) : base.slice(0, -3)
  const stack = dir ? dir.split('/') : []
  for (const part of target.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (!stack.length) return { href, external: false }
      stack.pop()
    } else stack.push(part)
  }
  const rel = stack.join('/')
  return known.has(rel) ? { href: '/notes/' + slugFor(rel) + suffix, external: false } : { href, external: false }
}

function codeFigure(code: Node, revision: string | undefined): Node[] {
  const body = textOf(code).replace(/\n$/, '')
  const classes = (code.properties?.className as string[] | undefined) ?? []
  const lang = String(classes.find((c) => c.startsWith('language-'))?.slice(9) ?? 'text')
  const attrs = metaAttrs(String(code.data?.meta ?? ''))
  if (lang === 'source-preview' && attrs.source) {
    const citation = parseCitation(attrs.source)
    const preview = citation ? sourcePreviewHast(body, citation, revision) : undefined
    if (preview) return preview
  }
  return figureHast(figureOf(lang, attrs, body))
}

export default function rehypeKb() {
  return (tree: Node, file: { path?: string }) => {
    const known = notePaths()
    const abs = file.path ?? ''
    const rel = abs.startsWith(CONTENT) ? relative(CONTENT, abs).split(sep).join('/') : ''
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
    const note = (file as { data?: { note?: { frontmatter?: Record<string, unknown> } } }).data?.note
    const revision = note?.frontmatter?.nieve_revision ? String(note.frontmatter.nieve_revision) : undefined

    const walk = (node: Node, skip: boolean): void => {
      if (!node.children) return
      const next: Node[] = []
      for (const child of node.children) {
        const tag = child.type === 'element' ? child.tagName : undefined
        if (tag === 'pre' && child.children?.[0]?.tagName === 'code') {
          next.push(...codeFigure(child.children[0], revision))
          continue
        }
        if (tag === 'table') {
          walk(child, skip)
          next.push(el('div', { className: ['kb-table-scroll'] }, [child]))
          continue
        }
        if (tag && tag.length === 2 && tag[0] === 'h' && tag[1] >= '1' && tag[1] <= '6') {
          const id = String(child.properties?.id ?? '')
          if (id) {
            child.properties = { ...child.properties, id }
            child.children = [el('a', { className: ['kb-anchor'], href: '#' + id }, child.children ?? [])]
          }
          next.push(child)
          continue
        }
        if (tag === 'a') {
          const href = String(child.properties?.href ?? '')
          const resolved = resolveHref(href, dir, known)
          child.properties = { ...child.properties, href: resolved.href }
          if (resolved.external) {
            child.properties.target = '_blank'
            child.properties.rel = 'noreferrer'
          }
          walk(child, true)
          next.push(child)
          continue
        }
        if (tag === 'code') {
          const snippet = inlineSnippet(textOf(child))
          if (snippet) {
            child.properties = { ...child.properties, dataCodeLang: snippet.lang }
            child.children = [txt(snippet.text)]
            next.push(child)
            continue
          }
          if (!skip && child.children?.length === 1 && child.children[0].type === 'text') {
            const value = child.children[0].value ?? ''
            if (isCommitHash(value)) {
              next.push(el('a', { href: REPO + '/commit/' + value, target: '_blank', rel: ['noreferrer'] }, [child]))
              continue
            }
          }
          next.push(child)
          continue
        }
        if (child.type === 'text' && !skip) {
          next.push(...prLinks(child.value ?? ''))
          continue
        }
        walk(child, skip || tag === 'code')
        next.push(child)
      }
      node.children = next
    }
    walk(tree, false)

    // Tables whose cells hold citations become stacked rows on narrow screens (see app.css).
    const tables = (node: Node): void => {
      for (const child of node.children ?? []) {
        if (child.tagName === 'table') {
          const rows = (child.children ?? []).filter((n) => n.tagName)
          const head = rows.find((row) => row.tagName === 'thead')
          const headRow = (head?.children ?? []).find((n) => n.tagName === 'tr')
          const headerCells = (headRow?.children ?? []).filter((n) => n.tagName === 'th')
          const labels = headerCells.map((cell) => textOf(cell).trim())
          let cited = false
          for (const body of rows) {
            for (const row of (body.children ?? []).filter((n) => n.tagName === 'tr')) {
              let i = 0
              for (const cell of (row.children ?? []).filter((n) => n.tagName === 'td')) {
                if (hasCitation(cell)) cited = true
                const label = labels[i++]
                if (label) cell.properties = { ...cell.properties, dataLabel: label }
              }
            }
          }
          if (cited) child.properties = { ...child.properties, className: ['kb-cite-table'] }
        }
        tables(child)
      }
    }
    tables(tree)
  }
}

function hasCitation(node: Node): boolean {
  if (node.type === 'mdxJsxTextElement' && node.name === 'Source') return true
  return (node.children ?? []).some(hasCitation)
}
