import remarkDirective from 'remark-directive'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import type { Options } from '@mdx-js/rollup'
import remarkKb from './remark-kb.ts'
import rehypeKb from './rehype-kb.ts'

/** One set of MDX options for the Vite build and for the type-check script. JSX is kept so Solid compiles it. */
export const mdxOptions: Options = {
  jsx: true,
  elementAttributeNameCase: 'html',
  stylePropertyNameCase: 'css',
  remarkPlugins: [remarkFrontmatter, remarkGfm, remarkDirective, remarkKb],
  rehypePlugins: [rehypeKb],
}
