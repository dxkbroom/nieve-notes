/**
 * Rehype plugin for the notes' MDX pipeline. It makes MDX pages render like the markdown pages:
 *  - drops the first h1 (the page header shows the title) and gives other headings anchor ids,
 *  - turns fenced code into the figure placeholders that lib/code.ts mounts as diff views,
 *  - links PR numbers (#162) and commit hashes in code spans to GitHub.
 */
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

const LANG_ALIASES: Record<string, string> = { nieve: 'rust', nv: 'rust', text: 'text', txt: 'text' }

function metaAttrs(meta: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const m of meta.matchAll(/([\w-]+)=("([^"]*)"|\S+)/g)) attrs[m[1]] = m[3] ?? m[2]
  return attrs
}

function codeFigure(code: Node): Node {
  const text = textOf(code).replace(/\n$/, '')
  const lang = String(((code.properties?.className as string[] | undefined) ?? []).find((c) => c.startsWith('language-'))?.slice(9) ?? 'text')
  const attrs = metaAttrs(code.data?.meta ?? '')
  const fallbackCode: Node = { type: 'element', tagName: 'code', properties: {}, children: [{ type: 'text', value: text }] }
  const fallback = (cls: string): Node => ({ type: 'element', tagName: 'pre', properties: { className: [cls] }, children: [fallbackCode] })
  if (lang === 'compare') {
    const [before = '', after = ''] = text.split(/^=====\s*$/m)
    return {
      type: 'element',
      tagName: 'figure',
      properties: {
        className: ['kb-code'],
        dataKind: 'diff',
        dataOldName: attrs.old ?? 'before.txt',
        dataNewName: attrs.new ?? 'after.txt',
        dataLang: LANG_ALIASES[attrs.lang ?? ''] ?? attrs.lang ?? '',
        dataOld: encodeURIComponent(before.replace(/^\n/, '')),
        dataNew: encodeURIComponent(after.replace(/^\n/, '')),
      },
      children: [{ type: 'element', tagName: 'div', properties: { className: ['kb-code-fallback', 'grid', 'gap-2', 'md:grid-cols-2'] }, children: [fallback('kb-compare'), fallback('kb-compare')] }],
    }
  }
  return {
    type: 'element',
    tagName: 'figure',
    properties: {
      className: ['kb-code'],
      dataKind: 'file',
      dataName: attrs.title ?? attrs.file ?? 'snippet.' + (lang === 'nieve' ? 'nv' : lang),
      dataLang: LANG_ALIASES[lang] ?? lang,
      dataSrc: encodeURIComponent(text),
    },
    children: [fallback('kb-code-fallback')],
  }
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
        const tag = child.type === 'element' ? child.tagName : undefined
        if (tag === 'pre' && child.children?.[0]?.tagName === 'code') {
          next.push(codeFigure(child.children[0]))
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
