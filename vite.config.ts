import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import mdx from '@mdx-js/rollup'
import { tanstackStart } from '@tanstack/solid-start/plugin/vite'
import viteSolid from '@solidjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { mdxOptions } from './mdx/options.ts'
import { readNotes } from './mdx/content.ts'

/**
 * The metadata for every note under content/, as a virtual module. The pages themselves compile
 * through MDX; this pass reads the same sources with remark so titles, headings, summaries and the
 * search text come from one parse instead of a second, regex-based reader in the browser.
 */
function contentNotes(): Plugin {
  const id = 'virtual:notes'
  const root = fileURLToPath(new URL('./content', import.meta.url))
  return {
    name: 'nieve-content-notes',
    configureServer(server) {
      // Adding, removing or editing a content file changes the metadata module.
      const refresh = (file: string) => {
        if (!file.startsWith(root) || !/\.mdx?$/.test(file)) return
        const mod = server.moduleGraph.getModuleById('\0' + id)
        if (mod) server.moduleGraph.invalidateModule(mod)
      }
      server.watcher.on('add', refresh).on('unlink', refresh).on('change', refresh)
    },
    resolveId: (source) => (source === id ? '\0' + id : undefined),
    async load(loaded) {
      if (loaded !== '\0' + id) return
      for (const rel of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
        if (/\.mdx?$/.test(rel)) this.addWatchFile(join(root, rel))
      }
      return 'export default ' + JSON.stringify(await readNotes(root))
    },
  }
}

export default defineConfig({
  server: { port: 4317 },
  // The alias lets .mdx files under content/ import from ~/ too (they sit outside the tsconfig's include).
  resolve: { tsconfigPaths: true, alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) } },
  // MDX compiles to JSX first, then vite-plugin-solid compiles that JSX for Solid.
  plugins: [
    contentNotes(),
    tailwindcss(),
    { enforce: 'pre', ...mdx({ ...mdxOptions, format: 'mdx', include: /\.mdx?$/ }) },
    tanstackStart(),
    viteSolid({ ssr: true, extensions: ['.mdx'] }),
  ],
})
