import { escapeHtml } from './code-figure.ts'
import { REPO } from './status-data.ts'

function sourceCitation(text: string, revision?: string) {
  const match = /^([\w.-]+(?:\/[\w.-]+)+?)(?::([1-9]\d*)(?:-([1-9]\d*))?)?(?:@([0-9a-f]{40}))?$/.exec(text)
  if (!match) return
  const [, path, first, last, override] = match
  const commit = override ?? revision
  if (!commit || !/^[0-9a-f]{40}$/.test(commit)) return
  const parts = path.split('/')
  if (!/\.[\w-]+$/.test(path) || parts.some((part) => part === '.' || part === '..')) return
  if (last && Number(last) < Number(first)) return
  const fragment = first ? '#L' + first + (last ? '-L' + last : '') : ''
  const label = last ? 'lines ' + first + '–' + last : first ? 'line ' + first : ''
  const href = REPO + '/blob/' + commit + '/' + parts.map(encodeURIComponent).join('/') + fragment
  return { href, path, label, first, last }
}

export function sourcePreview(text: string, source: string, revision?: string): string | undefined {
  const citation = sourceCitation(source, revision)
  if (!citation?.first) return
  const first = Number(citation.first)
  const lines = text.split('\n').map((line, index) =>
    '<span class="kb-source-line"><span aria-hidden="true" class="kb-source-number">' +
    (first + index) + '</span>' + escapeHtml(line) + '</span>',
  ).join('\n')
  return '<details class="kb-source-preview"><summary>Preview source</summary>' +
    '<div class="kb-source-header"><span>' + escapeHtml(citation.path) + ' · ' + citation.label + '</span>' +
    '<a href="' + citation.href + '" target="_blank" rel="noreferrer">Open on GitHub ↗</a></div>' +
    '<pre tabindex="0" aria-label="Source excerpt"><code>' + lines + '</code></pre></details>'
}

export function sourceCitationHtml(text: string, revision?: string): string | undefined {
  const citation = sourceCitation(text, revision)
  if (!citation) return
  const name = citation.path.split('/').slice(-2).join('/')
  const label = citation.path + (citation.label ? ' · ' + citation.label : '')
  const lines = citation.first ? 'L' + citation.first + (citation.last ? '–' + citation.last : '') : ''
  return '<a class="kb-source-cite" href="' + citation.href + '" target="_blank" rel="noreferrer"' +
    ' title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' +
    '<span class="kb-source-file-icon" aria-hidden="true">&lt;/&gt;</span>' +
    '<code>' + escapeHtml(name) + '</code>' +
    (lines ? '<span class="kb-source-range" aria-hidden="true">' + lines + '</span>' : '') + '</a>'
}
