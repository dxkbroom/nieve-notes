import type { Component } from 'solid-js'
import meta from 'virtual:notes'
import type { Heading, NoteMeta } from './note.ts'

export type { Heading, NoteMeta }

export type Note = NoteMeta & {
  /** The compiled page. Every note is MDX, so the body is always a component. */
  Component: Component<{ components?: Record<string, unknown> }>
}

/** Every page under /content, compiled at build time. */
const components = import.meta.glob(['/content/**/*.mdx', '/content/**/*.md'], {
  eager: true,
  import: 'default',
}) as Record<string, Note['Component']>

function componentFor(path: string): Note['Component'] {
  const found = components['/content/' + path + '.mdx'] ?? components['/content/' + path + '.md']
  if (!found) throw new Error('no compiled page for content/' + path)
  return found
}

/** Every note under content/, sorted the way the site lists them. */
export const notes: Note[] = meta.map((note) => ({ ...note, Component: componentFor(note.path) }))

export function noteBySlug(slug: string): Note | undefined {
  return notes.find((n) => n.slug === slug)
}
