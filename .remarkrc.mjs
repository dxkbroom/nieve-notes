// Lint for the .mdx pages under content/ (run with: bun run lint:mdx).
// remark-mdx makes JSX, imports and exports parse, so the markdown rules work on MDX pages too.
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkDirective from 'remark-directive'
import remarkLint from 'remark-lint'
import remarkLintNoLiteralUrls from 'remark-lint-no-literal-urls'
import remarkMdx from 'remark-mdx'
import remarkPresetLintRecommended from 'remark-preset-lint-recommended'
import remarkPresetLintConsistent from 'remark-preset-lint-consistent'

export default {
  plugins: [
    remarkFrontmatter,
    remarkGfm,
    remarkMdx,
    remarkDirective,
    remarkLint,
    remarkPresetLintRecommended,
    remarkPresetLintConsistent,
    // MDX has no <url> autolinks (they parse as JSX), so bare URLs are the only form that works.
    [remarkLintNoLiteralUrls, false],
  ],
}
