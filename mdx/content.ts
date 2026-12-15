/**
 * Build-time content reader. One remark parse per file gives the metadata the app needs (title,
 * summary, headings, search text, the "At a glance" bullets); the page body is compiled by MDX from
 * the same source. Nothing here ships to the browser.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMdx from 'remark-mdx'
import remarkDirective from 'remark-directive'
import { VFile } from 'vfile'
import remarkKb, { type NoteData } from './remark-kb.ts'
import { TAB_OF_DIR, shortLabel, slugFor } from './content-model.ts'
import type { NoteMeta } from '../src/lib/note.ts'

export { slugFor } from './content-model.ts'
export type { NoteMeta }

/** Hand-written summaries for the handoff files, which are written by other jobs. */
const SUMMARY_OVERRIDES: Record<string, string> = {
  'handoff/README': 'How the planner and the worker share work through this folder: the files, who writes what and how a task flows.',
  'handoff/STATE': 'The current picture from the planner: the plan, the repository, stack status, open PRs and what runs next.',
  'handoff/PROTOCOL': 'The rules both sides follow: task states, the merge gate, how drafts are opened and how reports are written.',
  'handoff/LOG': 'The running log of what the planner and the worker did.',
  'handoff/QUESTIONS': 'Questions the worker raised and the planner answers.',
  'handoff/STRINGS-NOTES': 'Notes for the strings worker about its worktree and what to read first.',
}

const processor = unified()
  .use(remarkParse)
  .use(remarkFrontmatter)
  .use(remarkGfm)
  .use(remarkMdx)
  .use(remarkDirective)
  .use(remarkKb)

/** The source after the frontmatter block, for the word count. */
function bodyOf(source: string): string {
  if (!source.startsWith('---\n')) return source
  const end = source.indexOf('\n---\n', 4)
  return end < 0 ? source : source.slice(end + 5)
}

const asString = (value: unknown): string => {
  if (value === undefined || value === null) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value)
}

const asOrder = (value: unknown): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 99
}

/** Every note under content/, sorted the way the site lists them. */
export async function readNotes(root: string): Promise<NoteMeta[]> {
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((rel) => rel.endsWith('.md') || rel.endsWith('.mdx'))
    .filter((rel) => !rel.startsWith('handoff/tmp/'))
    .sort()

  const notes: NoteMeta[] = []
  for (const rel of files) {
    const source = readFileSync(join(root, rel), 'utf8')
    const file = new VFile({ value: source, path: join(root, rel) })
    const tree = processor.parse(source)
    await processor.run(tree, file)
    const note = file.data.note as NoteData | undefined
    if (!note) throw new Error('no metadata for ' + rel)

    const data = note.frontmatter
    const relPath = rel.replace(/\.mdx?$/, '')
    const dir = relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : 'meta'
    const base = relPath.split('/').pop() ?? relPath
    const top = relPath.split('/')[0]
    const parts = relPath.split('/').slice(0, -1)
    const title = asString(data.title) || note.title || base
    const body = bodyOf(source)
    notes.push({
      slug: slugFor(relPath),
      path: relPath,
      section: asString(data.section) || dir,
      tab: TAB_OF_DIR[top] ?? 'other',
      folder: top === 'language' || top === 'handoff' ? parts.slice(1) : parts,
      file: base,
      title,
      label: asString(data.label) || shortLabel(title),
      summary: asString(data.summary) || SUMMARY_OVERRIDES[relPath] || note.summary,
      status: asString(data.status),
      lane: asString(data.lane),
      updated: asString(data.updated),
      order: asOrder(data.order),
      words: body.split(/\s+/).filter(Boolean).length,
      layout: asString(data.layout),
      revision: asString(data.nieve_revision),
      glance: note.glance,
      headings: note.headings,
      text: note.text,
    })
  }
  return notes.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}
