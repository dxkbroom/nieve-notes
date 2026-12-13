// Lint for the .mdx pages under content/ (run with: bun run lint:mdx).
// remark-mdx makes JSX, imports and exports parse, so the markdown rules work on MDX pages too.
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkLint from 'remark-lint'
import remarkMdx from 'remark-mdx'
import remarkPresetLintRecommended from 'remark-preset-lint-recommended'
import remarkPresetLintConsistent from 'remark-preset-lint-consistent'

export default {
  plugins: [
    remarkFrontmatter,
    remarkGfm,
    remarkMdx,
    remarkLint,
    remarkPresetLintRecommended,
    remarkPresetLintConsistent,
  ],
}
