/** The note metadata shape shared by the build-time reader and the app. */
export type Heading = { depth: number; text: string; id: string }

export type NoteMeta = {
  slug: string
  /** Path under content/ without the extension, e.g. language/strings/00-overview. */
  path: string
  /** The directory the file sits in, e.g. language/strings. */
  section: string
  /** The site section (tab) the note belongs to. */
  tab: string
  /** Folders below the tab root, e.g. ['strings'] for language/strings/x.mdx. */
  folder: string[]
  file: string
  title: string
  /** A shorter title for the sidebar. */
  label: string
  summary: string
  status: string
  lane: string
  updated: string
  order: number
  words: number
  /** The page layout from the frontmatter: "wide" gives the page more room. */
  layout: string
  /** The commit the note was written against, for source citations. */
  revision: string
  /** The bullets under "At a glance", as inline html, for the home page card. */
  glance: string[]
  headings: Heading[]
  /** Plain lower-case body text, trimmed, for search. */
  text: string
}
