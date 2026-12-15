import { dynamic } from '@solidjs/web'
import { resolveHref, type Note } from '~/lib/content.ts'

const TAGS = [
  'blockquote', 'br', 'code', 'del', 'details', 'div', 'em', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'img', 'input', 'li', 'ol', 'p', 'pre',
  'section', 'span', 'strong', 'summary', 'sup', 'table', 'button', 'figcaption', 'path', 'rect', 'svg', 'circle', 'tbody', 'td', 'th', 'thead', 'tr', 'ul',
]

/**
 * What an MDX page renders its markdown with. MDX looks every tag up in this map, so each one is a
 * Solid component; links are rewritten like the markdown pages' (a link to another note's .md or
 * .mdx file becomes its route).
 */
export function mdxComponents(note: Note): Record<string, unknown> {
  const dir = note.path.includes('/') ? note.path.slice(0, note.path.lastIndexOf('/')) : ''
  const map: Record<string, unknown> = {}
  for (const t of TAGS) map[t] = dynamic(() => t)
  map.a = (props: { href?: string; class?: string; title?: string; 'aria-label'?: string; children?: unknown }) => {
    const r = () => resolveHref(props.href ?? '', dir)
    return (
      <a href={r().href} class={props.class} title={props.title} aria-label={props['aria-label']} target={r().external ? '_blank' : undefined} rel={r().external ? 'noreferrer' : undefined}>
        {props.children as never}
      </a>
    )
  }
  return map
}
