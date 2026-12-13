import type { FileContents } from '@pierre/diffs'
import { highlightLang } from './code-figure'

type Lang = FileContents['lang']

/**
 * Finishes the code figures that content.ts and the MDX plugin render:
 *  - highlights code blocks and comparison panes with shiki (pierre-dark, the site's code theme),
 *  - renders real before/after diffs with @pierre/diffs,
 *  - renders mermaid diagrams in the site's dark theme,
 *  - wires the copy buttons.
 * Runs in the browser only; the server-rendered <pre> stays until then.
 */

/** Snippets rarely end with a newline; without one the diff view adds a "No newline at end of file" row. */
const nl = (s: string) => (s === '' || s.endsWith('\n') ? s : s + '\n')

let highlighter: Promise<typeof import('shiki')> | undefined

async function highlight(code: HTMLElement, text: string, lang: string) {
  const shiki = await (highlighter ??= import('shiki'))
  const { default: theme } = await import('@pierre/theme/pierre-dark')
  const wanted = highlightLang(lang)
  let html: string
  try {
    html = await shiki.codeToHtml(text, { lang: wanted, theme: theme as never })
  } catch {
    html = await shiki.codeToHtml(text, { lang: 'text', theme: theme as never })
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const fresh = doc.querySelector('code')
  if (!fresh) return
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

export async function mountCode(root: HTMLElement): Promise<() => void> {
  const cleanups: (() => void)[] = []
  wireCopy(root)
  const jobs: Promise<unknown>[] = []
  let mermaidIndex = 0

  for (const fig of Array.from(root.querySelectorAll<HTMLElement>('figure.kb-code, figure.kb-compare'))) {
    if (fig.dataset.mounted === '1') continue
    fig.dataset.mounted = '1'
    const kind = fig.dataset.kind

    if (kind === 'file') {
      const code = fig.querySelector<HTMLElement>('pre > code')
      if (code) jobs.push(highlight(code, decodeURIComponent(fig.dataset.src ?? ''), fig.dataset.lang ?? 'text').catch(() => {}))
    } else if (kind === 'compare') {
      for (const pane of Array.from(fig.querySelectorAll<HTMLElement>('.kb-pane'))) {
        const code = pane.querySelector<HTMLElement>('pre > code')
        if (code) jobs.push(highlight(code, decodeURIComponent(pane.dataset.src ?? ''), pane.dataset.lang ?? 'text').catch(() => {}))
      }
    } else if (kind === 'mermaid') {
      jobs.push(
        renderMermaid(fig, mermaidIndex++).catch((error) => {
          fig.dataset.mounted = '0'
          console.warn('diagram failed, keeping the source', error)
        }),
      )
    } else if (kind === 'diff') {
      jobs.push(
        import('@pierre/diffs').then(({ FileDiff, parseDiffFromFile }) => {
          const host = document.createElement('diffs-container')
          host.className = 'kb-code-host'
          fig.appendChild(host)
          const lang = (fig.dataset.lang || undefined) as Lang
          const view = new FileDiff({ theme: 'pierre-dark', diffStyle: 'split', overflow: 'wrap' })
          view.render({
            fileContainer: host,
            fileDiff: parseDiffFromFile(
              { name: fig.dataset.oldName ?? 'before.txt', contents: nl(decodeURIComponent(fig.dataset.old ?? '')), lang },
              { name: fig.dataset.newName ?? 'after.txt', contents: nl(decodeURIComponent(fig.dataset.new ?? '')), lang },
            ),
          })
          cleanups.push(() => view.cleanUp())
        }).catch((error) => {
          fig.dataset.mounted = '0'
          console.warn('diff view failed, keeping the plain block', error)
        }),
      )
    }
  }
  await Promise.all(jobs)
  return () => {
    for (const cleanup of cleanups) cleanup()
  }
}
