import grammarWasm from 'nieve-highlight/nieve.wasm?url'
import runtimeWasm from 'web-tree-sitter/web-tree-sitter.wasm?url'
import { escapeHtml } from './code-figure.ts'
import { scopeResolver, type ThemeLike } from './theme-scopes.ts'

type Nieve = typeof import('nieve-highlight')

let loaded: Promise<Nieve> | undefined

function load(): Promise<Nieve> {
  loaded ??= import('nieve-highlight').then(async (nieve) => {
    // Fetch the grammar ourselves: web-tree-sitter's Node check trips over the `process` shim some
    // bundlers leave in the browser. Bytes take the environment-independent path.
    const grammar = new Uint8Array(await (await fetch(grammarWasm)).arrayBuffer())
    await nieve.init({ grammar, runtime: runtimeWasm })
    return nieve
  })
  return loaded
}

function css(style: { color?: string; fontStyle?: string }): string {
  const declarations: string[] = []
  if (style.color) declarations.push('color:' + style.color)
  for (const part of (style.fontStyle ?? '').split(/\s+/).filter(Boolean)) {
    if (part === 'italic' || part === 'oblique') declarations.push('font-style:' + part)
    else if (part === 'bold') declarations.push('font-weight:bold')
    else if (part === 'underline') declarations.push('text-decoration:underline')
    else if (part === 'strikethrough') declarations.push('text-decoration:line-through')
  }
  return declarations.join(';')
}

/**
 * Render a Nieve snippet with the shared tree-sitter highlighter. `inline` returns the first line's
 * markup for a code span; otherwise each line becomes one `.line` span like Shiki emits.
 */
export async function renderNieve(text: string, theme: ThemeLike, inline = false): Promise<string> {
  const { highlightNieve } = await load()
  const result = await highlightNieve(text)
  const styleOf = scopeResolver(theme)
  const lines = inline ? [result.lines[0] ?? { text, spans: [] }] : result.lines

  return lines
    .map((line) => {
      let html = ''
      let consumed = 0
      for (const span of line.spans) {
        if (span.start > consumed) html += escapeHtml(line.text.slice(consumed, span.start))
        const style = css(styleOf(span.scope))
        const value = escapeHtml(line.text.slice(span.start, span.end))
        html += style ? '<span style="' + style + '">' + value + '</span>' : value
        consumed = span.end
      }
      html += escapeHtml(line.text.slice(consumed))
      return inline ? html : '<span class="line">' + html + '</span>'
    })
    .join('')
}
