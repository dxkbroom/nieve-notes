import { dynamic } from '@solidjs/web'
import { Source } from './Source.tsx'
import type { Note } from '~/lib/content.ts'

const TAGS = [
  'blockquote', 'br', 'code', 'del', 'details', 'div', 'em', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'img', 'input', 'li', 'ol', 'p', 'pre',
  'section', 'span', 'strong', 'summary', 'sup', 'table', 'button', 'figcaption', 'path', 'rect', 'svg', 'circle', 'tbody', 'td', 'th', 'thead', 'tr', 'ul', 'a',
]

/**
 * What an MDX page renders its markdown with. Every tag is a Solid component; Source is the
 * citation chip, bound to the commit the note pins.
 */
export function mdxComponents(note: Note): Record<string, unknown> {
  const map: Record<string, unknown> = {}
  for (const t of TAGS) map[t] = dynamic(() => t)
  map.Source = (props: { path: string; lines?: string; sha?: string }) => <Source {...props} revision={note.revision} />
  return map
}
