/**
 * Rehype plugin for the notes' MDX pipeline. It makes MDX pages render like the markdown pages:
 *  - drops the first h1 (the page header shows the title) and gives other headings anchor ids,
 *  - turns fenced code into the figure placeholders that lib/code.ts mounts as diff views,
 *  - links PR numbers (#162) and commit hashes in code spans to GitHub.
 */
import { figureHtml, figureOf, hastFromHtml } from '../src/lib/code-figure'

const REPO = 'https://github.com/dxkbroom/nieve'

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

function codeFigure(code: Node): Node {
  const text = textOf(code).replace(/\n$/, '')
  const lang = String(((code.properties?.className as string[] | undefined) ?? []).find((cl) => cl.startsWith('language-'))?.slice(9) ?? 'text')
  const attrs = metaAttrs(code.data?.meta ?? '')
  // The figure is built as HTML by the shared code-figure module, the same as for markdown pages.
  // MDX cannot compile raw HTML nodes, so parse the HTML into hast elements.
  return { type: 'kb-fragment', children: hastFromHtml(figureHtml(figureOf(lang, attrs, text))) } as unknown as Node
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
  return (tree: Node) => {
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
          next.push(...(codeFigure(child.children[0]).children ?? []))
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
        if (tag === 'code' && !skip && child.children?.length === 1 && child.children[0].type === 'text' && COMMIT.test(child.children[0].value ?? '')) {
          next.push(link(REPO + '/commit/' + child.children[0].value, [child]))
          continue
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
