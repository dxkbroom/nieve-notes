/**
 * Rehype plugin for the notes' MDX pipeline. It makes MDX pages render like the markdown pages:
 *  - drops the first h1 (the page header shows the title) and gives other headings anchor ids,
 *  - turns fenced code into the figure placeholders that lib/code.ts mounts as diff views,
 *  - links PR numbers (#162) and commit hashes in code spans to GitHub.
 */
import { figureHtml, figureOf, hastFromHtml, inlineSnippet } from '../src/lib/code-figure.ts'

import { sourceCitationHtml, sourcePreview } from '../src/lib/source-citation.ts'
import { REPO } from '../src/lib/status-data.ts'

type Node = {
  type: string
  tagName?: string
  value?: string
  name?: string | null
  properties?: Record<string, unknown>
  data?: { meta?: string | null }
  children?: Node[]
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}

const textOf = (n: Node): string => (n.type === 'text' ? (n.value ?? '') : (n.children ?? []).map(textOf).join(''))

function metaAttrs(meta: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const m of meta.matchAll(/([\w-]+)=("([^"]*)"|\S+)/g)) attrs[m[1]] = m[3] ?? m[2]
  return attrs
}

function codeFigure(code: Node, revision?: string): Node {
  const text = textOf(code).replace(/\n$/, '')
  const lang = String(((code.properties?.className as string[] | undefined) ?? []).find((cl) => cl.startsWith('language-'))?.slice(9) ?? 'text')
  const attrs = metaAttrs(code.data?.meta ?? '')
  // The figure is built as HTML by the shared code-figure module, the same as for markdown pages.
  // MDX cannot compile raw HTML nodes, so parse the HTML into hast elements.
  const preview = lang === 'source-preview' && attrs.source ? sourcePreview(text, attrs.source, revision) : undefined
  return { type: 'kb-fragment', children: hastFromHtml(preview ?? figureHtml(figureOf(lang, attrs, text))) } as unknown as Node
}

const COMMIT = /^(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,10}$/

const link = (href: string, children: Node[]): Node => ({
  type: 'element',
  tagName: 'a',
  properties: { href, target: '_blank', rel: ['noreferrer'] },
  children,
})

function prLinks(value: string): Node[] {
  const out: Node[] = []
  let last = 0
  for (const m of value.matchAll(/(^|[^\w&#/])#(\d{3})(?!\w)/g)) {
    const start = (m.index ?? 0) + m[1].length
    if (start > last) out.push({ type: 'text', value: value.slice(last, start) })
    out.push(link(REPO + '/pull/' + m[2], [{ type: 'text', value: '#' + m[2] }]))
    last = start + 1 + m[2].length
  }
  if (last < value.length) out.push({ type: 'text', value: value.slice(last) })
  return out
}

export default function rehypeKb() {
  return (tree: Node, file: { value: string | Uint8Array }) => {
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(String(file.value))?.[1]
    const revision = /^nieve_revision:[ \t]*"?([0-9a-f]{40})"?[ \t]*\r?$/m.exec(frontmatter ?? '')?.[1]
    const seen = new Map<string, number>()
    let seenTitle = false

    const walk = (node: Node, skip: boolean): void => {
      if (!node.children) return
      const next: Node[] = []
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i]
        if (child.type === 'kb-fragment') {
          next.push(...(child.children ?? []))
          continue
        }
        const tag = child.type === 'element' ? child.tagName : undefined
        if (tag === 'pre' && child.children?.[0]?.tagName === 'code') {
          next.push(...(codeFigure(child.children[0], revision).children ?? []))
          continue
        }
        if (tag === 'table') {
          walk(child, skip)
          next.push({ type: 'element', tagName: 'div', properties: { className: ['kb-table-scroll'] }, children: [child] })
          continue
        }
        if (tag && /^h[1-6]$/.test(tag)) {
          const depth = Number(tag[1])
          if (depth === 1 && !seenTitle) {
            seenTitle = true
            continue
          }
          const base = slugify(textOf(child)) || 'section'
          const n = seen.get(base) ?? 0
          seen.set(base, n + 1)
          const id = n === 0 ? base : base + '-' + n
          child.properties = { ...child.properties, id }
          child.children = [{ type: 'element', tagName: 'a', properties: { className: ['kb-anchor'], href: '#' + id }, children: child.children ?? [] }]
          next.push(child)
          continue
        }
        if (tag === 'code') {
          const snippet = inlineSnippet(textOf(child))
          if (snippet) {
            child.properties = { ...child.properties, 'data-code-lang': snippet.lang }
            child.children = [{ type: 'text', value: snippet.text }]
            next.push(child)
            continue
          }
        }
        if (tag === 'code' && !skip && child.children?.length === 1 && child.children[0].type === 'text') {
          const value = child.children[0].value ?? ''
          const citation = sourceCitationHtml(value, revision)
          if (citation) {
            next.push(...hastFromHtml(citation) as unknown as Node[])
            continue
          }
          if (COMMIT.test(value)) {
            next.push(link(REPO + '/commit/' + value, [child]))
            continue
          }
        }
        if (child.type === 'text' && !skip) {
          next.push(...prLinks(child.value ?? ''))
          continue
        }
        walk(child, skip || tag === 'a' || tag === 'code')
        next.push(child)
      }
      node.children = next
    }
    walk(tree, false)
  }
}
