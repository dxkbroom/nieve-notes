import { For, Show } from 'solid-js'
import { REPO, STATES, type Stack, type State } from '~/lib/status-data.ts'
import { PrLink } from './links.tsx'

export const stateMeta = (s: State) => STATES.find((x) => x.id === s)!

export function StateBadge(props: { state: State; label: string }) {
  return (
    <span class={'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ' + stateMeta(props.state).chip}>
      <span class={'h-1.5 w-1.5 rounded-full ' + stateMeta(props.state).dot} />
      {props.label}
    </span>
  )
}

/** One stack as an expandable row: state, branches, progress bar, then the summary, next step and PRs. */
export function StackCard(props: { stack: Stack; open: boolean; toggle: () => void }) {
  const s = () => props.stack
  return (
    <li class="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40 transition-colors hover:border-zinc-700">
      <button
        type="button"
        onClick={props.toggle}
        aria-expanded={props.open ? 'true' : 'false'}
        class="flex w-full items-start gap-3 px-4 py-3 text-left"
      >
        <span class={'mt-2 h-2.5 w-2.5 shrink-0 rounded-full ' + stateMeta(s().state).dot} />
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-center gap-2">
            <span class="font-medium text-zinc-100">{s().name}</span>
            <StateBadge state={s().state} label={s().stateLabel} />
            <Show when={s().task}>
              <span class="rounded border border-zinc-700 px-1.5 text-[11px] text-zinc-400">task {s().task}</span>
            </Show>
          </span>
          <span class="mt-1 block truncate font-mono text-xs text-zinc-500">{s().branches}</span>
          <span class="mt-2 block h-1 w-full overflow-hidden rounded-full bg-zinc-800">
            <span class={'block h-full rounded-full transition-all ' + stateMeta(s().state).bar} style={{ width: Math.round(s().progress * 100) + '%' }} />
          </span>
        </span>
        <span class={'mt-1 text-zinc-500 transition-transform ' + (props.open ? 'rotate-90' : '')}>›</span>
      </button>
      <Show when={props.open}>
        <div class="border-t border-zinc-800/80 px-4 py-3 pl-10 text-sm">
          <p class="text-zinc-300">{s().summary}</p>
          <p class="mt-2 text-zinc-400">
            <span class="font-medium text-zinc-200">Next: </span>
            {s().next}
          </p>
          <div class="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span>
              Lane <span class="text-zinc-300">{s().lane}</span>
            </span>
            <For each={s().prs}>{(pr) => <PrLink n={pr.n} />}</For>
          </div>
        </div>
      </Show>
    </li>
  )
}

export { REPO }
