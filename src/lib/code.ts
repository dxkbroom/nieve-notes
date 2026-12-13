import type { FileContents } from '@pierre/diffs'

type Lang = FileContents['lang']

/**
 * Turn the placeholders that content.ts renders for fenced code into
 * @pierre/diffs views. Runs in the browser only; the server-rendered <pre>
 * stays as the fallback until the view mounts.
 */
export async function mountCode(root: HTMLElement): Promise<() => void> {
  const { File, FileDiff, parseDiffFromFile } = await import('@pierre/diffs')
  const cleanups: (() => void)[] = []
  for (const fig of Array.from(root.querySelectorAll<HTMLElement>('figure.kb-code'))) {
    if (fig.dataset.mounted === '1') continue
    const host = document.createElement('diffs-container')
    host.className = 'kb-code-host'
    fig.appendChild(host)
    try {
      const lang = (fig.dataset.lang || undefined) as Lang
      if (fig.dataset.kind === 'diff') {
        const oldFile: FileContents = {
          name: fig.dataset.oldName ?? 'before.txt',
          contents: decodeURIComponent(fig.dataset.old ?? ''),
          lang,
        }
        const newFile: FileContents = {
          name: fig.dataset.newName ?? 'after.txt',
          contents: decodeURIComponent(fig.dataset.new ?? ''),
          lang,
        }
        const view = new FileDiff({ theme: 'pierre-dark', diffStyle: 'split' })
        view.render({ fileContainer: host, fileDiff: parseDiffFromFile(oldFile, newFile) })
        cleanups.push(() => view.cleanUp())
      } else {
        const view = new File({ theme: 'pierre-dark' })
        view.render({
          fileContainer: host,
          file: {
            name: fig.dataset.name ?? 'snippet.txt',
            contents: decodeURIComponent(fig.dataset.src ?? ''),
            lang,
          },
        })
        cleanups.push(() => view.cleanUp())
      }
      fig.dataset.mounted = '1'
    } catch (error) {
      host.remove()
      console.warn('code view failed, keeping the plain block', error)
    }
  }
  return () => {
    for (const cleanup of cleanups) cleanup()
  }
}
