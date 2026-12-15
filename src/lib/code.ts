import type { FileContents } from '@pierre/diffs'
import { APPEARANCE_CHANGE, DARK_QUERY, DEFAULT_PALETTE, PALETTES, isPalette, readAppearance, type Palette } from './appearance.ts'
import { highlightLang } from './code-figure.ts'
import { renderNieve } from './nieve-highlight.ts'
import type { ThemeLike } from './theme-scopes.ts'

type Lang = FileContents['lang']

/**
 * Finishes the code figures that content.ts and the MDX plugin render:
 *  - highlights code blocks and comparison panes with the selected Shiki theme,
 *  - renders real before/after diffs with @pierre/diffs,
 *  - renders mermaid diagrams in the site's color mode,
 *  - wires the copy buttons.
 * Runs in the browser only; the server-rendered <pre> stays until then.
 */

/** Snippets rarely end with a newline; without one the diff view adds a "No newline at end of file" row. */
const nl = (s: string) => (s === '' || s.endsWith('\n') ? s : s + '\n')

let highlighter: Promise<typeof import('shiki')> | undefined

type SnippetTheme = Palette | (typeof PALETTES)[Palette]['light']
const THEME_KEY = 'nieve-notes-snippet-theme'

let pickerId = 0

function createThemePicker(selected: Palette, onSelect: (theme: Palette) => void) {
  const menu = document.createElement('div')
  menu.id = 'kb-code-theme-' + ++pickerId
  menu.className = 'kb-theme-menu'
  menu.popover = 'auto'
  menu.setAttribute('role', 'group')
  menu.setAttribute('aria-label', 'Code theme')

  const title = document.createElement('div')
  title.className = 'kb-theme-title'
  title.textContent = 'Code theme'
  menu.appendChild(title)

  const triggers: HTMLButtonElement[] = []
  const options = new Map<Palette, HTMLButtonElement>()

  const updateTrigger = (trigger: HTMLButtonElement) => {
    trigger.title = 'Code theme: ' + PALETTES[selected].name
    trigger.setAttribute('aria-label', trigger.title)
  }

  for (const theme of Object.keys(PALETTES).filter(isPalette)) {
    const { name, colors, darkName, lightName } = PALETTES[theme]
    const option = document.createElement('button')
    option.type = 'button'
    option.className = 'kb-theme-option'
    option.setAttribute('aria-pressed', String(theme === selected))
    const swatch = document.createElement('span')
    swatch.className = 'kb-theme-swatch'
    swatch.setAttribute('aria-hidden', 'true')
    swatch.style.backgroundColor = colors[0]
    for (const color of colors.slice(1)) {
      const dot = document.createElement('span')
      dot.style.backgroundColor = color
      swatch.appendChild(dot)
    }
    option.append(swatch, name)
    option.title = name + (darkName ? " " + darkName : "") + " / " + (darkName ? name + " " : "") + lightName
    option.addEventListener('click', () => {
      menu.hidePopover()
      if (theme === selected) return
      selected = theme
      for (const [value, button] of options) button.setAttribute('aria-pressed', String(value === theme))
      for (const trigger of triggers) updateTrigger(trigger)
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
      updateTrigger(button)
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
  palette: ThemeLike,
  isCurrent: () => boolean,
) {
  const wanted = highlightLang(lang)
  if (wanted === 'nieve') {
    try {
      const html = await renderNieve(text, palette, code.hasAttribute('data-code-lang'))
      if (isCurrent()) code.innerHTML = html
    } catch (error) {
      // Keep the server-rendered plain block when the wasm or query cannot load.
      console.warn('Nieve highlighting failed', error)
    }
    return
  }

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
let diagramQueue = Promise.resolve()
let diagramId = 0

function renderMermaid(fig: HTMLElement, dark: boolean, isCurrent: () => boolean) {
  // Mermaid's configuration is shared across renders.
  diagramQueue = diagramQueue.then(async () => {
    if (!isCurrent()) return
    const mermaid = await (mermaidReady ??= import('mermaid').then((m) => m.default))
    if (!isCurrent()) return
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: dark ? 'dark' : 'default',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      flowchart: { curve: 'basis', padding: 12, nodeSpacing: 36, rankSpacing: 44, htmlLabels: true, useMaxWidth: true },
    })
    const source = decodeURIComponent(fig.dataset.src ?? '')
    const { svg } = await mermaid.render('kb-mermaid-' + ++diagramId, source)
    if (!isCurrent()) return
    const box = document.createElement('div')
    box.className = 'kb-mermaid-svg'
    box.innerHTML = svg
    const previous = fig.querySelector('.kb-mermaid-svg, pre')
    if (previous) previous.replaceWith(box)
    else fig.appendChild(box)
  }).catch((error) => {
    console.warn('diagram failed to render', error)
  })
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
  let diagramRevision = 0
  let previousDark: boolean | undefined
  let selected: Palette = DEFAULT_PALETTE
  const darkMedia = matchMedia(DARK_QUERY)
  const effectiveTheme = (dark: boolean) => dark ? selected : PALETTES[selected].light

  wireCopy(root)
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (isPalette(saved)) selected = saved
  } catch {
    // Keep the in-memory choice when browser storage is unavailable.
  }

  const picker = createThemePicker(selected, (theme) => {
    selected = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // The selection still applies for the current session.
    }
    refreshAppearance()
  })
  if (figures.some((fig) => fig.dataset.kind !== 'mermaid')) {
    root.appendChild(picker.menu)
    cleanups.push(() => picker.menu.remove())
  }

  for (const fig of figures) {
    const kind = fig.dataset.kind
    if (kind === 'mermaid') continue
    if (kind === 'diff') {
      void import('@pierre/diffs').then(({ FileDiff, parseDiffFromFile }) => {
        if (disposed) return
        const host = document.createElement('diffs-container')
        host.className = 'kb-code-host'
        const lang = (fig.dataset.lang || undefined) as Lang
        const trigger = picker.trigger()
        const options = {
          theme: effectiveTheme(previousDark ?? darkMedia.matches), diffStyle: 'split', overflow: 'wrap',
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
    const currentRevision = ++revision
    const isCurrent = () => !disposed && currentRevision === revision
    try {
      const shiki = await (highlighter ??= import('shiki'))
      const { default: palette } = await shiki.bundledThemes[theme]()
      if (!isCurrent()) return
      await Promise.all(codeBlocks.map(async ({ code, text, lang }) => {
        await highlight(shiki, code, text, lang, theme, palette, isCurrent)
        if (!isCurrent()) return
        const pre = code.closest('pre')
        if (!pre) return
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

  function refreshAppearance() {
    const { mode } = readAppearance()
    const dark = mode === 'dark' || (mode === 'system' && darkMedia.matches)
    if (dark !== previousDark) {
      previousDark = dark
      const current = ++diagramRevision
      for (const fig of figures) {
        if (fig.dataset.kind === 'mermaid') renderMermaid(fig, dark, () => !disposed && current === diagramRevision)
      }
    }
    const theme = effectiveTheme(dark)
    if (theme === appliedTheme) return
    appliedTheme = theme
    if (codeBlocks.length || picker.menu.isConnected) void applyTheme(theme)
  }

  let appliedTheme: SnippetTheme | undefined
  refreshAppearance()
  window.addEventListener(APPEARANCE_CHANGE, refreshAppearance)
  darkMedia.addEventListener('change', refreshAppearance)

  return () => {
    disposed = true
    window.removeEventListener(APPEARANCE_CHANGE, refreshAppearance)
    darkMedia.removeEventListener('change', refreshAppearance)
    for (const cleanup of cleanups) cleanup()
  }
}
