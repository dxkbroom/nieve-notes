/**
 * One model for fenced code, shared by the MDX rehype plugin and the browser code that mounts diffs.
 * It decides what a fence is (a code block, a side-by-side comparison, a real before/after diff, or a
 * diagram) and builds the hast the page renders.
 */

export type Attrs = Record<string, string>

export type HastText = { type: 'text'; value: string }
export type HastElement = { type: 'element'; tagName: string; properties?: Record<string, unknown>; children?: HastNode[] }
export type HastNode = HastText | HastElement

/** Fence languages mapped to what the highlighter knows. Nieve is rendered by lib/nieve-highlight.ts. */
const LANG_ALIASES: Record<string, string> = { nieve: 'nieve', nv: 'nieve', text: 'text', txt: 'text', plaintext: 'text' }

const EXT_LANG: Record<string, string> = {
  c: 'c', h: 'c', rs: 'rust', lua: 'lua', nv: 'nieve', js: 'javascript', ts: 'typescript', json: 'json', jsonc: 'jsonc',
  md: 'markdown', mdx: 'markdown', py: 'python', sh: 'bash', toml: 'toml', kdl: 'kdl', yml: 'yaml', yaml: 'yaml',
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

const el = (tagName: string, properties: Record<string, unknown>, children: HastNode[]): HastElement => ({ type: 'element', tagName, properties, children })
const text = (value: string): HastText => ({ type: 'text', value })

const COPY_ICON: HastElement = el('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, ariaHidden: 'true' }, [
  el('rect', { x: 5.5, y: 5.5, width: 8, height: 8, rx: 1.5 }, []),
  el('path', { d: 'M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2' }, []),
])

function copyButton(): HastElement {
  return el('button', { type: 'button', className: ['kb-copy'], ariaLabel: 'Copy code', title: 'Copy code' }, [
    COPY_ICON,
    el('span', { className: ['kb-copy-label'] }, [text('Copy')]),
  ])
}

function bar(title: string, lang: string, copy: boolean): HastElement {
  return el('div', { className: ['kb-code-bar'] }, [
    el('span', { className: ['kb-code-title'] }, [text(title)]),
    el('span', { className: ['kb-code-lang'] }, [text(langLabel(lang))]),
    ...(copy ? [copyButton()] : []),
  ])
}

function pre(body: string, numbered: boolean): HastElement {
  return el('pre', { className: ['kb-code-pre' + (numbered ? ' kb-numbered' : '')] }, [el('code', {}, [text(body)])])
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

export function figureHast(fig: Figure): HastNode[] {
  if (fig.kind === 'mermaid') {
    return [el('figure', { className: ['kb-code', 'kb-mermaid'], dataKind: 'mermaid', dataSrc: encodeURIComponent(fig.text) }, [pre(fig.text, false)])]
  }
  if (fig.kind === 'compare') {
    return [
      el('figure', { className: ['kb-compare'], dataKind: 'compare' }, fig.panes.map((p) =>
        el('div', { className: ['kb-pane'], dataLang: p.lang, dataSrc: encodeURIComponent(p.text) }, [
          bar(p.name, p.lang, true),
          pre(p.text, wantsLineNumbers(p.text, p.lang)),
        ]),
      )),
    ]
  }
  if (fig.kind === 'diff') {
    return [
      el('figure', {
        className: ['kb-code'],
        dataKind: 'diff',
        dataOldName: fig.oldName,
        dataNewName: fig.newName,
        dataLang: diffLang(fig.lang),
        dataOld: encodeURIComponent(fig.old),
        dataNew: encodeURIComponent(fig.new),
      }, [
        el('div', { className: ['kb-code-fallback', 'kb-diff-fallback'] }, [pre(fig.old, false), pre(fig.new, false)]),
      ]),
    ]
  }
  return [
    el('figure', { className: ['kb-code'], dataKind: 'file', dataLang: fig.lang, dataSrc: encodeURIComponent(fig.text) }, [
      bar(fig.name, fig.lang, true),
      pre(fig.text, wantsLineNumbers(fig.text, fig.lang)),
    ]),
  ]
}
