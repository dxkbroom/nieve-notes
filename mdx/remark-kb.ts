/**
 * Remark plugin shared by the metadata pass and the MDX compiler. It works on the mdast tree, so
 * the sidebar headings, anchors, search text and the rendered page all come from one parse:
 *  - parses frontmatter, gives headings ids (once) and collects them for the sidebar and TOC,
 *  - turns :cite[path:lines] directives into <Source> components,
 *  - reads Entry/Question component props as headings,
 *  - derives the summary, the "At a glance" bullets and the search text.
 */
import type { Root } from 'mdast'
import type { VFile } from 'vfile'
import { EXIT, SKIP, visit } from 'unist-util-visit'
import { toString } from 'mdast-util-to-string'
import { toHast } from 'mdast-util-to-hast'
import { toHtml } from 'hast-util-to-html'
import { parse as parseYaml } from 'yaml'
import { parseCitation, slugify, truncateWords } from './content-model.ts'

type AnyNode = {
  type: string
  name?: string
  tagName?: string
  value?: unknown
  attributes?: { type: string; name: string; value?: unknown }[]
  children?: AnyNode[]
  data?: Record<string, unknown>
  depth?: number
  lang?: string | null
  meta?: string | null
  position?: { start?: { offset?: number }; end?: { offset?: number } }
}

export type NoteHeading = { depth: number; text: string; id: string }

export type NoteData = {
  frontmatter: Record<string, unknown>
  title?: string
  summary: string
  glance: string[]
  headings: NoteHeading[]
  text: string
}

const PREFERRED_SECTIONS = ['goal', 'result', 'summary', 'tl;dr', 'overview']
const SKIP_SUMMARY_PREFIXES = ['part of', 'previous:', 'next:', 'status:', 'see ', 'back to ']

/** The source text a node covers, so directive labels with nested directives still read correctly. */
function sliceOf(source: string, node: AnyNode): string {
  const start = node.position?.start?.offset
  const end = node.position?.end?.offset
  return typeof start === 'number' && typeof end === 'number' ? source.slice(start, end) : ''
}

/** :cite[docs/x.md:12-14] -> docs/x.md:12-14, taken from the source because the label contains a directive. */
function citationText(source: string, node: AnyNode): string {
  const slice = sliceOf(source, node)
  const open = slice.indexOf('[')
  const close = slice.lastIndexOf(']')
  if (open < 0 || close <= open) return toString(node as never).trim()
  return slice.slice(open + 1, close).replaceAll('\\:', ':').trim()
}

const isHeaderKey = (value: string) =>
  value.length > 0 && [...value].every((c) => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '_' || c === '-')

/**
 * Older handoff task files open with bare `status: merged` lines instead of a fenced frontmatter block.
 * Treat that opening run as frontmatter so it neither renders as a paragraph nor hides the metadata.
 */
function liftHandoffHeader(root: AnyNode, source: string, path: string): void {
  if (!path.replaceAll('\\', '/').includes('content/handoff/')) return
  const first = root.children?.find((n) => n.type !== 'yaml')
  if (!first || first.type !== 'paragraph') return
  const lines = sliceOf(source, first).split('\n')
  if (!lines.length) return
  for (const line of lines) {
    const colon = line.indexOf(':')
    if (colon <= 0 || !isHeaderKey(line.slice(0, colon).trim())) return
  }
  const index = root.children!.indexOf(first)
  root.children![index] = { type: 'yaml', value: lines.join('\n'), position: first.position }
}

function attribute(node: AnyNode, name: string): string {
  const found = node.attributes?.find((a) => a.name === name)
  if (!found) return ''
  if (typeof found.value === 'string') return found.value
  if (found.value && typeof found.value === 'object' && 'value' in found.value) return String((found.value as { value: unknown }).value)
  return ''
}

function headingId(text: string, seen: Map<string, number>): string {
  const base = slugify(text) || 'section'
  const n = seen.get(base) ?? 0
  seen.set(base, n + 1)
  return n === 0 ? base : base + '-' + n
}

function collectText(node: AnyNode, out: string[]): void {
  if (node.type === 'text' || node.type === 'inlineCode') out.push(String(node.value ?? ''))
  if (node.type === 'yaml' || node.type === 'code' || node.type === 'html') return
  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    for (const a of node.attributes ?? []) if (typeof a.value === 'string') out.push(a.value)
  }
  for (const child of node.children ?? []) collectText(child, out)
}

/** Replace links and JSX nodes with their text so the home page card can render the bullet as inline HTML. */
function simplify(node: AnyNode): AnyNode[] {
  if (node.type === 'element' && node.tagName === 'a') return (node.children ?? []).flatMap(simplify)
  if (node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement') {
    const label = attribute(node, 'at')
    return label ? [{ type: 'text', value: label }] : []
  }
  if (node.type === 'element' || node.type === 'root') node.children = (node.children ?? []).flatMap(simplify)
  return [node]
}

/** The bullet text as inline HTML: paragraphs unwrapped, links removed (the card is itself a link). */
function glanceHtml(list: AnyNode): string[] {
  const bullets: string[] = []
  for (const item of list.children ?? []) {
    if (item.type !== 'listItem') continue
    const inline = (item.children ?? []).flatMap((child) => (child.type === 'paragraph' ? child.children ?? [] : [child]))
    const hast = toHast({ type: 'root', children: inline } as never, { allowDangerousHtml: true }) as unknown as AnyNode
    const clean = { ...hast, children: (hast.children ?? []).flatMap(simplify) }
    bullets.push(toHtml(clean as never, { allowDangerousHtml: true }))
  }
  return bullets
}

function summarize(paragraphs: { section: string; text: string }[]): string {
  const usable = (p: string) =>
    p.length > 20 && !SKIP_SUMMARY_PREFIXES.some((prefix) => p.toLowerCase().startsWith(prefix))
  const preferred = paragraphs.find((p) => {
    const section = p.section.toLowerCase()
    return PREFERRED_SECTIONS.some((name) => section === name || section.startsWith(name + ' '))
  })
  const first = (preferred ? [preferred.text] : []).concat(paragraphs.map((p) => p.text)).filter(usable)[0] ?? ''
  return truncateWords(first, 200)
}

export default function remarkKb() {
  return (tree: Root, file: VFile) => {
    const root = tree as unknown as AnyNode
    const source = typeof file.value === 'string' ? file.value : ''
    liftHandoffHeader(root, source, file.path ?? '')

    // Frontmatter: the first yaml node, if there is one.
    let frontmatter: Record<string, unknown> = {}
    const yaml = root.children?.find((n) => n.type === 'yaml')
    if (yaml && typeof yaml.value === 'string') {
      try {
        const parsed = parseYaml(yaml.value)
        if (parsed && typeof parsed === 'object') frontmatter = parsed as Record<string, unknown>
      } catch (error) {
        file.message('frontmatter is not valid YAML: ' + String(error))
      }
    }

    const seen = new Map<string, number>()
    const headings: NoteHeading[] = []
    let title: string | undefined

    // The page header already shows the title, so drop the first h1 from the body (as the old renderer did).
    visit(tree, (node, index, parent) => {
      const n = node as unknown as AnyNode
      if (n.type !== 'heading' || n.depth !== 1) return
      title = toString(node as never)
      if (parent && typeof index === 'number') (parent as unknown as { children: unknown[] }).children.splice(index, 1)
      return EXIT
    })

    // :cite[...] -> <Source ... />; a malformed citation fails the build instead of rendering oddly.
    visit(tree, (node, index, parent) => {
      const n = node as unknown as AnyNode & { name?: string }
      if (n.type !== 'textDirective' || n.name !== 'cite') return
      const raw = citationText(source, node as unknown as AnyNode)
      const parsed = parseCitation(raw)
      const replacement = (() => {
        if (!parsed) {
          throw new Error((file.path ? file.path + ': ' : '') + 'invalid citation :cite[' + raw + ']')
        }
        const attributes: NonNullable<AnyNode['attributes']> = [{ type: 'mdxJsxAttribute', name: 'path', value: parsed.path }]
        if (parsed.first) attributes.push({ type: 'mdxJsxAttribute', name: 'lines', value: parsed.first + (parsed.last ? '-' + parsed.last : '') })
        if (parsed.sha) attributes.push({ type: 'mdxJsxAttribute', name: 'sha', value: parsed.sha })
        return { type: 'mdxJsxTextElement', name: 'Source', attributes, children: [] }
      })()
      if (parent && typeof index === 'number') (parent as unknown as { children: unknown[] }).children[index] = replacement
      return SKIP
    })

    // Headings: ids and the sidebar list.
    const walkHeadings = (node: AnyNode): void => {
      if (node.type === 'heading' && typeof node.depth === 'number') {
        const text = toString(node as never)
        const id = headingId(text, seen)
        node.data = { ...node.data, hProperties: { ...(node.data?.hProperties as object | undefined), id } }
        if (node.depth >= 2 && node.depth <= 3) headings.push({ depth: node.depth, text: text.trim(), id })
        return
      }
      if (node.type === 'mdxJsxFlowElement' && (node.name === 'Entry' || node.name === 'Question')) {
        if (node.name === 'Entry') {
          const date = attribute(node, 'date')
          const headingTitle = attribute(node, 'title')
          const text = [date, headingTitle].filter(Boolean).join(': ')
          headings.push({ depth: 2, text, id: headingId(text, seen) })
        } else {
          const headingTitle = attribute(node, 'title')
          headings.push({ depth: 3, text: headingTitle, id: headingId(headingTitle, seen) })
        }
        return
      }
      for (const child of node.children ?? []) walkHeadings(child)
    }
    walkHeadings(root)

    // Paragraphs by section, for the summary, plus the "At a glance" list.
    const paragraphs: { section: string; text: string }[] = []
    let section = ''
    let glance: string[] = []
    const walkBody = (node: AnyNode): void => {
      if (node.type === 'heading') section = toString(node as never)
      if (node.type === 'paragraph') paragraphs.push({ section, text: toString(node as never) })
      const children = node.children ?? []
      for (let i = 0; i < children.length; i++) {
        const child = children[i]
        if (child.type === 'heading' && toString(child as never).trim().toLowerCase() === 'at a glance') {
          for (const next of children.slice(i + 1)) {
            if (next.type === 'heading') break
            if (next.type === 'list') {
              glance = glanceHtml(next)
              break
            }
          }
        }
        walkBody(child)
      }
    }
    walkBody(root)

    const words: string[] = []
    collectText(root, words)
    const text = words.join(' ').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 12000)
    const summary = summarize(paragraphs)

    const data: NoteData = { frontmatter, title, summary, glance, headings, text }
    file.data.note = data
  }
}

