import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import mdx from '@mdx-js/rollup'
import { tanstackStart } from '@tanstack/solid-start/plugin/vite'
import viteSolid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { mdxOptions } from './mdx/options.ts'

/**
 * The text of every content/**\/*.mdx file, as a virtual module. MDX files compile to components, so
 * the site reads their frontmatter, headings and search text from here instead of from a ?raw import.
 */
function mdxSources(): Plugin {
  const id = 'virtual:mdx-sources'
  const root = fileURLToPath(new URL('./content', import.meta.url))
  return {
    name: 'nieve-mdx-sources',
    configureServer(server) {
      // A new or removed file changes the module's list of files.
      const refresh = (file: string) => {
        if (!file.startsWith(root) || !file.endsWith('.mdx')) return
        const mod = server.moduleGraph.getModuleById('\0' + id)
        if (mod) server.moduleGraph.invalidateModule(mod)
      }
      server.watcher.on('add', refresh).on('unlink', refresh)
    },
    resolveId: (source) => (source === id ? '\0' + id : undefined),
    load(loaded) {
      if (loaded !== '\0' + id) return
      const out: Record<string, string> = {}
      for (const rel of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
        if (!rel.endsWith('.mdx')) continue
        const file = join(root, rel)
        this.addWatchFile(file)
        out['/content/' + rel] = readFileSync(file, 'utf8')
      }
      return 'export default ' + JSON.stringify(out)
    },
  }
}

export default defineConfig({
  server: { port: 4317 },
  // The alias lets .mdx files under content/ import from ~/ too (they sit outside the tsconfig's include).
  resolve: { tsconfigPaths: true, alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) } },
  // MDX compiles to JSX first, then vite-plugin-solid compiles that JSX for Solid.
  plugins: [mdxSources(), tailwindcss(), { enforce: 'pre', ...mdx({ ...mdxOptions, format: 'mdx', include: /\.mdx$/ }) }, tanstackStart(), viteSolid({ ssr: true, extensions: ['.mdx'] })],
})
