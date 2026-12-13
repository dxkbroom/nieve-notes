/** The id a heading gets from its text. Shared by the markdown renderer, the MDX heading plugin (mdx/rehype-kb.ts keeps the same rule) and note components. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
}
