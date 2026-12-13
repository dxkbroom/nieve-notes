/**
 * Type-checks the .mdx files under content/. Each one is compiled to JSX (the same options the site
 * uses), written to .mdx-check/ as a checkJs module, and type-checked against the kit's real prop
 * types: a misspelled prop, a missing required prop or an unknown component fails here.
 *
 * Run with: bun scripts/check-mdx.ts
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from '@mdx-js/mdx'
import { mdxOptions } from '../mdx/options.ts'

const root = new URL('..', import.meta.url).pathname
const out = join(root, '.mdx-check')
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const files = readdirSync(join(root, 'content'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.mdx'))
const names = new Map<string, string>()
for (const rel of files) {
  const src = readFileSync(join(root, 'content', rel), 'utf8')
  const { remarkPlugins, rehypePlugins } = mdxOptions
  const compiled = await compile(
    { value: src, path: join(root, 'content', rel) },
    { jsx: true, jsxImportSource: '@solidjs/web', format: 'mdx', remarkPlugins, rehypePlugins, elementAttributeNameCase: 'html', stylePropertyNameCase: 'css' },
  )
  const name = rel.replace(/[\\/]/g, '__').replace(/\.mdx$/, '.jsx')
  names.set(name, 'content/' + rel)
  writeFileSync(join(out, name), '// @ts-check\n// compiled from content/' + rel + '\n' + String(compiled))
}

const proc = spawnSync('bunx', ['tsc', '-p', 'tsconfig.mdx.json', '--runExternalCode'], { cwd: root, encoding: 'utf8' })
const text = proc.stdout + proc.stderr
// Point each error at the .mdx file it came from.
const fixed = text.replace(/\.mdx-check\/([\w.-]+\.jsx)/g, (m: string, f: string) => names.get(f) ?? m)
if (proc.status !== 0) {
  console.error(fixed.trim())
  console.error('\nmdx type check failed (errors show the compiled line, not the .mdx line).')
  process.exit(1)
}
console.log('mdx type check: ' + files.length + ' files ok')
