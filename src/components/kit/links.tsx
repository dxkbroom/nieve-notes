import { For, Show } from 'solid-js'
import { REPO } from '~/lib/status-data.ts'

/** A pull request number linked to its page on GitHub. */
export function PrLink(props: { n: number }) {
  return (
    <a
      href={REPO + '/pull/' + props.n}
      target="_blank"
      rel="noreferrer"
      class="inline-block rounded border border-zinc-700 px-1.5 py-0.5 font-mono text-[11px] leading-none text-sky-400 hover:border-sky-600 hover:text-sky-300"
    >
      #{props.n}
    </a>
  )
}

/** A commit hash linked to its commit page. */
export function CommitLink(props: { sha: string }) {
  return (
    <a
      href={REPO + '/commit/' + props.sha}
      target="_blank"
      rel="noreferrer"
      class="inline-block rounded border border-zinc-700 bg-zinc-950/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-zinc-300 hover:border-sky-600 hover:text-sky-300"
    >
      {props.sha}
    </a>
  )
}

/** A row of PR chips; long lists collapse to the first few and a count. */
export function PrList(props: { prs: number[]; max?: number; nowrap?: boolean }) {
  const max = () => props.max ?? 5
  return (
    <span class={'inline-flex items-center gap-1 ' + (props.nowrap ? 'flex-nowrap whitespace-nowrap' : 'flex-wrap')}>
      <For each={props.prs.slice(0, max())}>{(n) => <PrLink n={n} />}</For>
      <Show when={props.prs.length > max()}>
        <span class="text-[11px] text-zinc-500" title={props.prs.slice(max()).map((n) => '#' + n).join(', ')}>
          +{props.prs.length - max()} more
        </span>
      </Show>
    </span>
  )
}
