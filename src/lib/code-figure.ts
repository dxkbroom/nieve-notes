/**
 * One model for fenced code, shared by the markdown renderer (content.ts) and the MDX rehype plugin.
 * It decides what a fence is (a code block, a side-by-side comparison, a real before/after diff, or a
 * mermaid diagram) and builds the HTML both pipelines emit. lib/code.ts highlights and wires it up
 * in the browser.
 */

export type Attrs = Record<string, string>

/** Fence languages mapped to what the highlighter knows. Nieve is rendered by lib/nieve-highlight.ts. */
const LANG_ALIASES: Record<string, string> = { nieve: 'nieve', nv: 'nieve', text: 'text', txt: 'text', plaintext: 'text' }

const EXT_LANG: Record<string, string> = {
  c: 'c', h: 'c', rs: 'rust', lua: 'lua', nv: 'nieve', js: 'javascript', ts: 'typescript', json: 'json', jsonc: 'jsonc',
  md: 'markdown', py: 'python', sh: 'bash', toml: 'toml', kdl: 'kdl', yml: 'yaml', yaml: 'yaml',
}

const LANG_LABEL: Record<string, string> = {
  c: 'C', rust: 'Rust', lua: 'Lua', nieve: 'Nieve', javascript: 'JavaScript', typescript: 'TypeScript', json: 'JSON', jsonc: 'JSONC',
  markdown: 'Markdown', python: 'Python', bash: 'Shell', shell: 'Shell', toml: 'TOML', kdl: 'KDL', yaml: 'YAML', text: 'Text', mermaid: 'Diagram',
}

export const escapeHtml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** An optional language hint at the beginning of a Markdown code span. */
export function inlineSnippet(text: string) {
  const match = /^\{([a-z][\w+-]*)\} (\S.*)$/i.exec(text)
  if (match) return { lang: match[1].toLowerCase(), text: match[2] }
}

const extOf = (name: string) => (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? '').toLowerCase()

/** The language a pane is written in: the fence's lang, or the file extension when the fence names none. */
export function paneLang(name: string, lang: string | undefined): string {
  if (lang) return lang
  return EXT_LANG[extOf(name)] ?? 'text'
}

export const langLabel = (lang: string) => LANG_LABEL[lang] ?? (lang ? lang[0].toUpperCase() + lang.slice(1) : 'Text')
export const highlightLang = (lang: string) => LANG_ALIASES[lang] ?? lang

/** Pierre's diff view only knows bundled Shiki languages, so Nieve diffs keep Rust's grammar. */
export const diffLang = (lang: string) => {
  const known = highlightLang(lang)
  return known === 'nieve' ? 'rust' : known
}

const PLAIN = new Set(['text', 'txt', ''])

/** Line numbers only help in longer source code, not in short snippets, output or plain text. */
export function wantsLineNumbers(text: string, lang: string): boolean {
  return !PLAIN.has(lang) && text.split('\n').length > 12
}

const COPY_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>'

function copyButton(): string {
  return '<button type="button" class="kb-copy" aria-label="Copy code" title="Copy code">' + COPY_ICON + '<span class="kb-copy-label">Copy</span></button>'
}

function bar(title: string, lang: string, copy: boolean): string {
  return (
    '<div class="kb-code-bar">' +
    '<span class="kb-code-title">' + escapeHtml(title) + '</span>' +
    '<span class="kb-code-lang">' + escapeHtml(langLabel(lang)) + '</span>' +
    (copy ? copyButton() : '') +
    '</div>'
  )
}

function pre(text: string, numbered: boolean): string {
  return '<pre class="kb-code-pre' + (numbered ? ' kb-numbered' : '') + '"><code>' + escapeHtml(text) + '</code></pre>'
}

export type Figure =
  | { kind: 'file'; name: string; lang: string; text: string }
  | { kind: 'compare'; panes: { name: string; lang: string; text: string }[] }
  | { kind: 'diff'; oldName: string; newName: string; lang: string; old: string; new: string }
  | { kind: 'mermaid'; text: string }

/** Work out what a fence is from its language and attributes. */
export function figureOf(lang: string, attrs: Attrs, text: string): Figure {
  const body = text.replace(/\n$/, '')
  if (lang === 'mermaid') return { kind: 'mermaid', text: body }
  if (lang === 'compare' || lang === 'diff') {
    const [before = '', after = ''] = body.split(/^=====\s*$/m)
    const oldName = attrs.old ?? attrs.left ?? 'before.txt'
    const newName = attrs.new ?? attrs.right ?? 'after.txt'
    const clean = (s: string) => s.replace(/^\n/, '').replace(/\n$/, '')
    if (lang === 'diff') return { kind: 'diff', oldName, newName, lang: attrs.lang ?? '', old: clean(before), new: clean(after) }
    return {
      kind: 'compare',
      panes: [
        { name: oldName, lang: paneLang(oldName, attrs.lang), text: clean(before) },
        { name: newName, lang: paneLang(newName, attrs.lang), text: clean(after) },
      ],
    }
  }
  return { kind: 'file', name: attrs.title ?? attrs.file ?? 'snippet.' + (lang === 'nieve' ? 'nv' : lang || 'txt'), lang: lang || 'text', text: body }
}

export function figureHtml(fig: Figure): string {
  if (fig.kind === 'mermaid') {
    return (
      '<figure class="kb-code kb-mermaid" data-kind="mermaid" data-src="' + encodeURIComponent(fig.text) + '">' +
      pre(fig.text, false) +
      '</figure>'
    )
  }
  if (fig.kind === 'compare') {
    return (
      '<figure class="kb-compare" data-kind="compare">' +
      fig.panes
        .map(
          (p) =>
            '<div class="kb-pane" data-lang="' + escapeHtml(p.lang) + '" data-src="' + encodeURIComponent(p.text) + '">' +
            bar(p.name, p.lang, true) +
            pre(p.text, wantsLineNumbers(p.text, p.lang)) +
            '</div>',
        )
        .join('') +
      '</figure>'
    )
  }
  if (fig.kind === 'diff') {
    return (
      '<figure class="kb-code" data-kind="diff"' +
      ' data-old-name="' + escapeHtml(fig.oldName) + '" data-new-name="' + escapeHtml(fig.newName) + '"' +
      ' data-lang="' + escapeHtml(diffLang(fig.lang)) + '"' +
      ' data-old="' + encodeURIComponent(fig.old) + '"' +
      ' data-new="' + encodeURIComponent(fig.new) + '">' +
      '<div class="kb-code-fallback kb-diff-fallback">' + pre(fig.old, false) + pre(fig.new, false) + '</div>' +
      '</figure>'
    )
  }
  return (
    '<figure class="kb-code" data-kind="file" data-lang="' + escapeHtml(fig.lang) + '" data-src="' + encodeURIComponent(fig.text) + '">' +
    bar(fig.name, fig.lang, true) +
    pre(fig.text, wantsLineNumbers(fig.text, fig.lang)) +
    '</figure>'
  )
}

/* ---------- HTML string to hast, for the MDX pipeline (it cannot compile raw HTML nodes) ---------- */

type Hast = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Hast[] }

const camel = (name: string) => (name.startsWith('data-') || name.startsWith('aria-') ? name : name.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase()))

const unescapeHtml = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/** Parse the small, well-formed HTML that figureHtml writes into hast nodes. */
export function hastFromHtml(html: string): Hast[] {
  const root: Hast = { type: 'root', children: [] }
  const stack: Hast[] = [root]
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|[^<]+/g
  for (const m of html.matchAll(re)) {
    const top = stack[stack.length - 1]
    if (m[1]) {
      if (stack.length > 1) stack.pop()
    } else if (m[2]) {
      const properties: Record<string, unknown> = {}
      for (const a of m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) {
        const key = camel(a[1])
        const value = unescapeHtml(a[2] ?? '')
        if (a[1] === 'class') properties.className = value.split(/\s+/).filter(Boolean)
        else properties[key] = value
      }
      const el: Hast = { type: 'element', tagName: m[2], properties, children: [] }
      top.children!.push(el)
      if (!m[4] && !['br', 'img', 'hr', 'input'].includes(m[2])) stack.push(el)
    } else if (!m[0].startsWith('<!--')) {
      top.children!.push({ type: 'text', value: unescapeHtml(m[0]) })
    }
  }
  return root.children!
}
