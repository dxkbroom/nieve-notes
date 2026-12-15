import { Show } from 'solid-js'
import { citationInfo, type CitationInfo } from '~/lib/source-citation.ts'

/** src/vm.rs:131-143 -> {path, first, last}. */
function range(lines: string | undefined): { first?: string; last?: string } {
  if (!lines) return {}
  const dash = lines.indexOf('-')
  return dash > 0 ? { first: lines.slice(0, dash), last: lines.slice(dash + 1) } : { first: lines }
}

/**
 * A source citation, written as :cite[src/vm.rs:131-143] in a note. The token is parsed when the
 * page is built, so this only needs to turn it into the chip (or plain code when the note pins no commit).
 */
export function Source(props: { path: string; lines?: string; sha?: string; revision?: string }) {
  const info = (): CitationInfo | undefined => {
    const { first, last } = range(props.lines)
    return citationInfo({ path: props.path, first, last, sha: props.sha }, props.revision)
  }
  const raw = () => props.path + (props.lines ? ':' + props.lines : '') + (props.sha ? '@' + props.sha : '')
  return (
    <Show when={info()} fallback={<code>{raw()}</code>}>
      <a
        class="kb-source-cite"
        href={info()!.href}
        target="_blank"
        rel="noreferrer"
        title={info()!.label}
        aria-label={info()!.label}
      >
        <span class="kb-source-file-icon" aria-hidden="true">
          {'</>'}
        </span>
        <code>{info()!.name}</code>
        <Show when={info()!.lines}>
          <span class="kb-source-range" aria-hidden="true">
            {info()!.lines}
          </span>
        </Show>
      </a>
    </Show>
  )
}
