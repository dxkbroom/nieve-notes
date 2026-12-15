import { type Citation } from './citation.ts'
import { REPO } from './status-data.ts'
import { type HastNode, type HastElement } from './code-figure.ts'

export type CitationInfo = {
  href: string
  path: string
  /** Two trailing path segments, for the chip. */
  name: string
  /** Full path and line range, for the tooltip. */
  label: string
  /** L12–14, or empty when the citation has no line range. */
  lines: string
  /** lines 12–14, or empty. */
  range: string
}

const isSha = (value: string) => value.length === 40 && [...value].every((c) => (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))

/** Resolve a citation token against the note's pinned commit. Without a commit there is nothing to link to. */
export function citationInfo(citation: Citation, revision?: string): CitationInfo | undefined {
  const commit = citation.sha ?? revision
  if (!commit || !isSha(commit)) return undefined
  const parts = citation.path.split('/')
  const fragment = citation.first ? '#L' + citation.first + (citation.last ? '-L' + citation.last : '') : ''
  const lines = citation.last ? 'L' + citation.first + '–' + citation.last : citation.first ? 'L' + citation.first : ''
  const range = citation.last ? 'lines ' + citation.first + '–' + citation.last : citation.first ? 'line ' + citation.first : ''
  return {
    href: REPO + '/blob/' + commit + '/' + parts.map(encodeURIComponent).join('/') + fragment,
    path: citation.path,
    name: parts.slice(-2).join('/'),
    label: citation.path + (range ? ' · ' + range : ''),
    lines,
    range,
  }
}

const el = (tagName: string, properties: Record<string, unknown>, children: HastNode[] = []): HastElement => ({ type: 'element', tagName, properties, children })
const text = (value: string): HastNode => ({ type: 'text', value })

/** A fenced `source-preview` block: the cited lines, with their real line numbers. */
export function sourcePreviewHast(body: string, citation: Citation, revision?: string): HastNode[] | undefined {
  const info = citationInfo(citation, revision)
  if (!info || !citation.first) return undefined
  const first = Number(citation.first)
  const lines = body.split('\n').map((line, index) =>
    el('span', { className: ['kb-source-line'] }, [
      el('span', { ariaHidden: 'true', className: ['kb-source-number'] }, [text(String(first + index))]),
      text(line),
    ]),
  )
  return [
    el('details', { className: ['kb-source-preview'] }, [
      el('summary', {}, [text('Preview source')]),
      el('div', { className: ['kb-source-header'] }, [
        el('span', {}, [text(info.path + (info.range ? ' · ' + info.range : ''))]),
        el('a', { href: info.href, target: '_blank', rel: ['noreferrer'] }, [text('Open on GitHub ↗')]),
      ]),
      el('pre', { tabIndex: 0, ariaLabel: 'Source excerpt' }, [
        el('code', {}, lines.flatMap((line) => [line, text('\n')])),
      ]),
    ]),
  ]
}
