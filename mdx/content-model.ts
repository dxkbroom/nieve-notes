/**
 * Build-time content model shared by the markdown pipeline (remark/rehype plugins) and the
 * virtual module that hands note metadata to the app. Nothing in here runs in the browser.
 */
import { slugify } from '../src/lib/slug.ts'

export { parseCitation, isCommitHash, type Citation } from '../src/lib/citation.ts'

/** Which site section a top-level content directory belongs to. */
export const TAB_OF_DIR: Record<string, string> = {
  research: 'kb',
  design: 'kb',
  discussion: 'kb',
  language: 'language',
  handoff: 'handoff',
}

/** Sections whose notes keep a short slug (the file name). Every other section uses its path. */
export const SHORT_SLUG_SECTIONS = new Set(['research', 'design', 'discussion'])

export function slugFor(rel: string): string {
  const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : 'meta'
  const base = rel.split('/').pop() ?? rel
  return SHORT_SLUG_SECTIONS.has(dir) ? base : rel.replace(/\//g, '--').toLowerCase()
}

/** A short sidebar label: drops the "Report for" prefix and "(as of ...)" suffix. */
export function shortLabel(title: string): string {
  let label = title
  if (label.toLowerCase().startsWith('report for ')) label = 'Report ' + label.slice('report for '.length)
  const asOf = label.toLowerCase().indexOf(' (as of')
  if (asOf >= 0 && label.endsWith(')')) label = label.slice(0, asOf).trimEnd()
  return label.trim()
}

/** Cut at a word boundary so a summary does not stop mid-word. */
export function truncateWords(text: string, max: number): string {
  if (text.length <= max) return text
  const head = text.slice(0, max)
  const cut = head.lastIndexOf(' ')
  return (cut > 0 ? head.slice(0, cut) : head).trimEnd() + '…'
}

export { slugify }
