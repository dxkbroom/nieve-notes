import type { FileContents } from '@pierre/diffs'
import { highlightLang } from './code-figure'

type Lang = FileContents['lang']

/**
 * Finishes the code figures that content.ts and the MDX plugin render:
 *  - highlights code blocks and comparison panes with the selected Shiki theme,
 *  - renders real before/after diffs with @pierre/diffs,
 *  - renders mermaid diagrams in the site's dark theme,
 *  - wires the copy buttons.
 * Runs in the browser only; the server-rendered <pre> stays until then.
 */

/** Snippets rarely end with a newline; without one the diff view adds a "No newline at end of file" row. */
const nl = (s: string) => (s === '' || s.endsWith('\n') ? s : s + '\n')

let highlighter: Promise<typeof import('shiki')> | undefined

const SNIPPET_THEMES = {
  'catppuccin-mocha': { name: 'Catppuccin Mocha', colors: ['#1e1e2e', '#cba6f7', '#a6e3a1', '#89b4fa'] },
  'tokyo-night': { name: 'Tokyo Night', colors: ['#1a1b26', '#bb9af7', '#9ece6a', '#7aa2f7'] },
  'kanagawa-wave': { name: 'Kanagawa Wave', colors: ['#1f1f28', '#957fb8', '#98bb6c', '#7e9cd8'] },
  'gruvbox-dark-medium': { name: 'Gruvbox Dark', colors: ['#282828', '#d3869b', '#b8bb26', '#fabd2f'] },
  'everforest-dark': { name: 'Everforest Dark', colors: ['#2d353b', '#d699b6', '#a7c080', '#7fbbb3'] },
} as const

type SnippetTheme = keyof typeof SNIPPET_THEMES
const THEME_KEY = 'nieve-notes-snippet-theme'
const DEFAULT_THEME: SnippetTheme = 'catppuccin-mocha'

function isSnippetTheme(value: string | null): value is SnippetTheme {
  return value !== null && Object.hasOwn(SNIPPET_THEMES, value)
}

let selectedTheme: SnippetTheme = DEFAULT_THEME

let pickerId = 0

function createThemePicker(onSelect: (theme: SnippetTheme) => void) {
  const menu = document.createElement('div')
  menu.id = 'kb-code-theme-' + ++pickerId
  menu.className = 'kb-code-theme-menu'
  menu.popover = 'auto'
  menu.setAttribute('role', 'group')
  menu.setAttribute('aria-label', 'Code theme')

  const title = document.createElement('div')
  title.className = 'kb-code-theme-title'
  title.textContent = 'Code theme'
  menu.appendChild(title)

  const triggers: HTMLButtonElement[] = []
  const options = new Map<SnippetTheme, HTMLButtonElement>()

  const updateTrigger = (trigger: HTMLButtonElement, theme: SnippetTheme) => {
    const { name, colors } = SNIPPET_THEMES[theme]
    trigger.title = 'Code theme: ' + name
    trigger.setAttribute('aria-label', trigger.title)
    trigger.style.setProperty('--kb-theme-accent', colors[1])
  }

  for (const theme of Object.keys(SNIPPET_THEMES).filter(isSnippetTheme)) {
    const { name, colors } = SNIPPET_THEMES[theme]
    const option = document.createElement('button')
    option.type = 'button'
    option.className = 'kb-code-theme-option'
    option.setAttribute('aria-pressed', String(theme === selectedTheme))
    const swatch = document.createElement('span')
    swatch.className = 'kb-code-theme-swatch'
    swatch.setAttribute('aria-hidden', 'true')
    swatch.style.backgroundColor = colors[0]
    for (const color of colors.slice(1)) {
      const dot = document.createElement('span')
      dot.style.backgroundColor = color
      swatch.appendChild(dot)
    }
    option.append(swatch, name)
    option.addEventListener('click', () => {
      menu.hidePopover()
      if (theme === selectedTheme) return
      for (const [value, button] of options) button.setAttribute('aria-pressed', String(value === theme))
      for (const trigger of triggers) updateTrigger(trigger, theme)
      onSelect(theme)
    })
    menu.appendChild(option)
    options.set(theme, option)
  }

  return {
    menu,
    trigger() {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'kb-code-theme-trigger'
      button.popoverTargetElement = menu
      button.innerHTML = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path d="M8 2a6 6 0 1 0 0 12h1a1.4 1.4 0 0 0 1-2.4 1.1 1.1 0 0 1 .8-1.9H12A2 2 0 0 0 14 7.5 6 6 0 0 0 8 2Z"/><path stroke-linecap="round" d="M5 6h.01M8 4.6h.01M11 6h.01M4.5 9h.01"/></svg><span>Theme</span>'
      updateTrigger(button, selectedTheme)
      triggers.push(button)
      return button
    },
  }
}

async function highlight(
  shiki: typeof import('shiki'),
  code: HTMLElement,
  text: string,
  lang: string,
  theme: SnippetTheme,
  isCurrent: () => boolean,
) {
  const wanted = highlightLang(lang)
  let html: string
  try {
    html = await shiki.codeToHtml(text, { lang: wanted, theme })
  } catch {
    html = await shiki.codeToHtml(text, { lang: 'text', theme })
  }
  if (!isCurrent()) return
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const fresh = doc.querySelector(code.hasAttribute('data-code-lang') ? 'code > .line' : 'code')
  if (!fresh) return
  if (code.hasAttribute('data-code-lang')) {
    code.innerHTML = fresh.innerHTML
    return
  }
  // Shiki puts a newline text node between its .line spans. The spans are display:block and the
  // code is white-space: pre-wrap, so those newlines would each render as an extra blank line.
  for (const node of Array.from(fresh.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === '') node.remove()
  }
  code.innerHTML = fresh.innerHTML
}

function wireCopy(root: HTMLElement) {
  for (const btn of Array.from(root.querySelectorAll<HTMLButtonElement>('button.kb-copy'))) {
    if (btn.dataset.wired === '1') continue
    btn.dataset.wired = '1'
    btn.addEventListener('click', async () => {
      const holder = btn.closest<HTMLElement>('[data-src]')
      const text = decodeURIComponent(holder?.dataset.src ?? '')
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        const ta = document.createElement('textarea')
        ta.value = text
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        ta.remove()
      }
      const label = btn.querySelector('.kb-copy-label')
      if (label) label.textContent = 'Copied'
      btn.classList.add('kb-copied')
      setTimeout(() => {
        if (label) label.textContent = 'Copy'
        btn.classList.remove('kb-copied')
      }, 1600)
    })
  }
}

let mermaidReady: Promise<typeof import('mermaid').default> | undefined

async function renderMermaid(fig: HTMLElement, index: number) {
  const mermaid = await (mermaidReady ??= import('mermaid').then((m) => {
    m.default.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      themeVariables: {
        darkMode: true,
        background: '#09090b',
        primaryColor: '#18181b',
        primaryTextColor: '#e4e4e7',
        primaryBorderColor: '#3f3f46',
        secondaryColor: '#1e293b',
        tertiaryColor: '#111113',
        lineColor: '#71717a',
        textColor: '#e4e4e7',
        mainBkg: '#18181b',
        nodeBorder: '#3f3f46',
        clusterBkg: '#111113',
        edgeLabelBackground: '#09090b',
        fontSize: '14px',
      },
      flowchart: { curve: 'basis', padding: 12, nodeSpacing: 36, rankSpacing: 44, htmlLabels: true, useMaxWidth: true },
    })
    return m.default
  }))
  const source = decodeURIComponent(fig.dataset.src ?? '')
  const { svg } = await mermaid.render('kb-mermaid-' + index + '-' + Math.random().toString(36).slice(2, 7), source)
  const box = document.createElement('div')
  box.className = 'kb-mermaid-svg'
  box.innerHTML = svg
  fig.querySelector('pre')?.remove()
  fig.appendChild(box)
}

export function mountCode(root: HTMLElement): () => void {
  const figures = Array.from(root.querySelectorAll<HTMLElement>('figure.kb-code, figure.kb-compare'))
  const cleanups: (() => void)[] = []
  const diffUpdates: ((theme: SnippetTheme) => void)[] = []
  const codeBlocks = Array.from(root.querySelectorAll<HTMLElement>('code[data-code-lang]'), (code) => ({
    code, text: code.textContent ?? '', lang: code.dataset.codeLang ?? 'text',
  }))
  let disposed = false
  let revision = 0

  wireCopy(root)
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (isSnippetTheme(saved)) selectedTheme = saved
  } catch {
    // Keep the in-memory choice when browser storage is unavailable.
  }

  const picker = createThemePicker((theme) => {
    selectedTheme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // The selection still applies for the current session.
    }
    void applyTheme(theme)
  })
  if (figures.some((fig) => fig.dataset.kind !== 'mermaid')) {
    root.appendChild(picker.menu)
    cleanups.push(() => picker.menu.remove())
  }

  for (const [index, fig] of figures.entries()) {
    const kind = fig.dataset.kind
    if (kind === 'mermaid') {
      if (fig.dataset.mounted !== '1') {
        fig.dataset.mounted = '1'
        void renderMermaid(fig, index).catch((error) => {
          delete fig.dataset.mounted
          console.warn('diagram failed, keeping the source', error)
        })
      }
    } else if (kind === 'diff') {
      void import('@pierre/diffs').then(({ FileDiff, parseDiffFromFile }) => {
        if (disposed) return
        const host = document.createElement('diffs-container')
        host.className = 'kb-code-host'
        const lang = (fig.dataset.lang || undefined) as Lang
        const trigger = picker.trigger()
        const options = {
          theme: selectedTheme, diffStyle: 'split', overflow: 'wrap',
          renderHeaderMetadata: () => trigger,
        } as const
        const view = new FileDiff(options)
        fig.appendChild(host)
        cleanups.push(() => {
          view.cleanUp()
          host.remove()
          delete fig.dataset.mounted
        })
        view.render({
          fileContainer: host,
          fileDiff: parseDiffFromFile(
            { name: fig.dataset.oldName ?? 'before.txt', contents: nl(decodeURIComponent(fig.dataset.old ?? '')), lang },
            { name: fig.dataset.newName ?? 'after.txt', contents: nl(decodeURIComponent(fig.dataset.new ?? '')), lang },
          ),
        })
        fig.dataset.mounted = '1'
        diffUpdates.push((theme) => {
          view.setOptions({ ...options, theme })
          view.rerender()
        })
      }).catch((error) => {
        fig.querySelector('.kb-code-host')?.remove()
        console.warn('diff view failed, keeping the plain block', error)
      })
    } else {
      const panes = kind === 'compare' ? Array.from(fig.querySelectorAll<HTMLElement>('.kb-pane')) : [fig]
      for (const pane of panes) {
        const copy = pane.querySelector('.kb-copy')
        if (copy) {
          const trigger = picker.trigger()
          copy.before(trigger)
          cleanups.push(() => trigger.remove())
        }
        const code = pane.querySelector<HTMLElement>('pre > code')
        if (code) codeBlocks.push({ code, text: decodeURIComponent(pane.dataset.src ?? ''), lang: pane.dataset.lang ?? 'text' })
      }
    }
  }

  async function applyTheme(theme: SnippetTheme) {
    root.style.setProperty('--kb-inline-accent', SNIPPET_THEMES[theme].colors[1])
    const currentRevision = ++revision
    const isCurrent = () => !disposed && currentRevision === revision
    try {
      const shiki = await (highlighter ??= import('shiki'))
      const { default: palette } = await shiki.bundledThemes[theme]()
      if (!isCurrent()) return
      await Promise.all(codeBlocks.map(async ({ code, text, lang }) => {
        await highlight(shiki, code, text, lang, theme, isCurrent)
        if (!isCurrent() || code.hasAttribute('data-code-lang')) return
        const pre = code.parentElement!
        const background = palette.bg ?? palette.colors?.['editor.background']
        const foreground = palette.fg ?? palette.colors?.['editor.foreground']
        if (background) pre.style.setProperty('--kb-snippet-bg', background)
        if (foreground) pre.style.setProperty('--kb-snippet-fg', foreground)
        const lineNumber = palette.colors?.['editorLineNumber.foreground']
        if (lineNumber) pre.style.setProperty('--kb-snippet-gutter', lineNumber)
        else pre.style.removeProperty('--kb-snippet-gutter')
      }))
      if (isCurrent()) diffUpdates.forEach((update) => update(theme))
    } catch (error) {
      console.warn('snippet theme failed to load', error)
    }
  }

  root.style.setProperty('--kb-inline-accent', SNIPPET_THEMES[selectedTheme].colors[1])
  if (codeBlocks.length || picker.menu.isConnected) void applyTheme(selectedTheme)

  return () => {
    disposed = true
    for (const cleanup of cleanups) cleanup()
  }
}
