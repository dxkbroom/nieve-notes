import type { JSX } from '@solidjs/web'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { notes } from '~/lib/content.ts'
import { MERGES, STACKS, STATES, stackById, type State } from '~/lib/status-data.ts'
import { CommitLink, PrList } from './links.tsx'
import { StateBadge, stateMeta } from './stack.tsx'

/* ---------- search box shared by the data components ---------- */

export function SearchBox(props: { value: string; onInput: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={props.value}
      onInput={(e) => props.onInput(e.currentTarget.value)}
      placeholder={props.placeholder}
      class="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-sky-600 sm:max-w-xs"
    />
  )
}

/* ---------- sortable, filterable table ---------- */

export type Col<T> = { label: string; sort?: (row: T) => string | number; cell: (row: T) => JSX.Element; class?: string }

export function DataTable<T>(props: {
  cols: Col<T>[]
  rows: T[]
  search: (row: T) => string
  filter?: boolean
  noun?: string
  initialSort?: { col: number; desc?: boolean }
}) {
  const [query, setQuery] = createSignal('')
  const [sort, setSort] = createSignal<{ col: number; desc: boolean } | null>(
    props.initialSort ? { col: props.initialSort.col, desc: !!props.initialSort.desc } : null,
  )
  const rows = createMemo(() => {
    const q = query().trim().toLowerCase()
    let out = q ? props.rows.filter((r) => props.search(r).toLowerCase().includes(q)) : props.rows.slice()
    const s = sort()
    const get = s && props.cols[s.col]?.sort
    if (s && get) {
      out = out.sort((a, b) => {
        const x = get(a)
        const y = get(b)
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })
        return s.desc ? -c : c
      })
    }
    return out
  })
  const toggle = (i: number) => {
    const s = sort()
    if (!s || s.col !== i) setSort({ col: i, desc: false })
    else if (!s.desc) setSort({ col: i, desc: true })
    else setSort(null)
  }
  return (
    <div class="kb-raw my-6 space-y-2">
      <Show when={props.filter}>
        <div class="flex flex-wrap items-center gap-3">
          <SearchBox value={query()} onInput={setQuery} placeholder={'Filter ' + (props.noun ?? 'rows') + '…'} />
          <span class="text-xs text-zinc-500">
            {rows().length} of {props.rows.length} {props.noun ?? 'rows'}
          </span>
        </div>
      </Show>
      <div class="kb-scroll overflow-x-auto rounded-xl border border-zinc-800">
        <table class="w-full min-w-[34rem] border-collapse text-sm">
          <thead class="bg-zinc-900/80">
            <tr>
              <For each={props.cols}>
                {(c, i) => (
                  <th
                    class="border-b border-zinc-800 px-3 py-2 text-left text-xs font-semibold tracking-wide text-zinc-400 uppercase"
                    aria-sort={sort()?.col === i() ? (sort()!.desc ? 'descending' : 'ascending') : 'none'}
                  >
                    <Show when={c.sort} fallback={c.label}>
                      <button type="button" onClick={() => toggle(i())} class="inline-flex items-center gap-1 uppercase hover:text-zinc-100">
                        {c.label}
                        <span class={sort()?.col === i() ? 'text-sky-400' : 'text-zinc-700'}>
                          {sort()?.col === i() ? (sort()!.desc ? '↓' : '↑') : '↕'}
                        </span>
                      </button>
                    </Show>
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={rows()} fallback={<tr><td colspan={props.cols.length} class="px-3 py-6 text-center text-zinc-500">Nothing matches.</td></tr>}>
              {(row) => (
                <tr class="border-b border-zinc-800/70 last:border-0 odd:bg-zinc-900/20 hover:bg-zinc-800/30">
                  <For each={props.cols}>{(c) => <td class={'px-3 py-2 align-top text-zinc-300 ' + (c.class ?? '')}>{c.cell(row)}</td>}</For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </div>
  )
}


/* ---------- the merge timeline, from the status data ---------- */

const stamp = (at: string) => {
  const [d, t = '00:00'] = at.split(' ')
  return Date.parse(d + 'T' + t + ':00Z')
}
const shortTime = (at: string) => {
  const [h, m] = (at.split(' ')[1] ?? '00:00').split(':').map(Number)
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM')
}

export function MergeTimeline(props: { batch: 'evening' | 'dawn' | 'night' | 'earlier' | 'all' }) {
  const items = () =>
    MERGES.filter((m) => props.batch === 'all' || m.batch === props.batch)
      .map((m) => ({ m, stack: stackById(m.stack)! }))
      .filter((x) => x.stack)
  const timed = () => items().filter((x) => x.m.at.includes(' '))
  const t0 = () => Math.min(...timed().map((x) => stamp(x.m.at)))
  const t1 = () => Math.max(...timed().map((x) => stamp(x.m.at)))
  const pos = (at: string) => ((stamp(at) - t0()) / Math.max(1, t1() - t0())) * 100
  const gap = (i: number) => {
    const prev = items()[i - 1]
    const cur = items()[i]
    if (!prev || !prev.m.at.includes(' ') || !cur.m.at.includes(' ')) return ''
    const min = Math.round((stamp(cur.m.at) - stamp(prev.m.at)) / 60000)
    return '+' + (min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min')
  }
  return (
    <div class="kb-raw my-6">
      <Show when={timed().length > 1}>
        <div class="mb-6 px-3 sm:px-8">
          <div class="relative h-12">
            <div class="absolute top-3 right-0 left-0 h-0.5 rounded bg-zinc-800" />
            <For each={timed()}>
              {(x, i) => (
                <div class="absolute top-0 -translate-x-1/2" style={{ left: pos(x.m.at) + '%' }}>
                  <a
                    href={'#merge-' + x.m.commit}
                    title={x.stack.name + ' · ' + x.m.label}
                    class="block h-6 w-6 rounded-full border-2 border-zinc-950 bg-emerald-400 text-center text-[10px] leading-5 font-bold text-zinc-950 hover:bg-emerald-300"
                  >
                    {i() + 1}
                  </a>
                  <span class={'mt-1 block text-center text-[10px] whitespace-nowrap text-zinc-500 ' + (i() === 0 || i() === timed().length - 1 ? '' : 'hidden sm:block')}>
                    {shortTime(x.m.at)}
                  </span>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>
      <ol class="relative ml-3 border-l border-zinc-800">
        <For each={items()}>
          {(x, i) => (
            <li id={'merge-' + x.m.commit} class="relative scroll-mt-20 pb-4 pl-6 last:pb-0">
              <span class="absolute top-3 -left-[11px] flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[10px] font-bold text-zinc-950 ring-4 ring-zinc-950">
                {i() + 1}
              </span>
              <div class="rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 transition-colors hover:border-zinc-700">
                <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p class="font-medium text-zinc-100">{x.stack.name}</p>
                  <p class="text-xs text-zinc-500">
                    {x.m.label}
                    <Show when={gap(i())}>
                      <span class="ml-2 text-zinc-600">{gap(i())}</span>
                    </Show>
                  </p>
                </div>
                <p class="mt-1 flex flex-wrap items-center gap-1.5">
                  <CommitLink sha={x.m.commit} />
                  <Show when={x.stack.prs.length > 0}>
                    <PrList prs={x.stack.prs.map((p) => p.n)} max={4} />
                  </Show>
                  <Show when={x.stack.task}>
                    <span class="rounded border border-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-500">task {x.stack.task}</span>
                  </Show>
                </p>
              </div>
            </li>
          )}
        </For>
      </ol>
    </div>
  )
}

/* ---------- cards for the tasks in a given state ---------- */

export function TaskCards(props: { state: State }) {
  const list = () => STACKS.filter((s) => s.state === props.state).sort((a, b) => (a.task ?? '').localeCompare(b.task ?? ''))
  const brief = (task?: string) => (task ? notes.find((n) => n.path.startsWith('handoff/tasks/' + task)) : undefined)
  return (
    <div class="kb-raw my-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <For each={list()}>
        {(s) => (
          <article class="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 transition-colors hover:border-zinc-700">
            <header class="flex items-center justify-between gap-2">
              <span class="font-mono text-2xl font-semibold text-zinc-100">{s.task ?? '—'}</span>
              <span class="flex items-center gap-2">
                <span class="rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400">lane {s.lane}</span>
                <span class="relative flex h-2.5 w-2.5" title={stateMeta(s.state).label}>
                  <span class={'absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ' + stateMeta(s.state).dot} />
                  <span class={'relative inline-flex h-2.5 w-2.5 rounded-full ' + stateMeta(s.state).dot} />
                </span>
              </span>
            </header>
            <h3 class="mt-2 font-medium text-zinc-100">{s.name}</h3>
            <p class="mt-1 truncate font-mono text-xs text-zinc-500" title={s.branches}>{s.branches}</p>
            <p class="mt-3 text-sm leading-snug text-zinc-400">{s.summary}</p>
            <p class="mt-3 border-t border-zinc-800/80 pt-3 text-xs leading-snug text-zinc-500">{s.next}</p>
            <Show when={brief(s.task)}>
              <a href={'/notes/' + brief(s.task)!.slug} class="mt-3 text-xs text-sky-400 hover:underline">
                Task brief →
              </a>
            </Show>
          </article>
        )}
      </For>
    </div>
  )
}

/* ---------- every stack, as a sortable table ---------- */

export function StackTable() {
  const order = STATES.map((s) => s.id)
  const commitOf = (id: string) => MERGES.find((m) => m.stack === id)?.commit
  return (
    <DataTable
      filter
      noun="stacks"
      rows={STACKS}
      search={(s) => [s.name, s.branches, s.lane, s.task ?? '', s.stateLabel, commitOf(s.id) ?? '', s.prs.map((p) => '#' + p.n).join(' ')].join(' ')}
      cols={[
        {
          label: 'Stack',
          sort: (s) => s.name,
          cell: (s) => (
            <div>
              <p class="font-medium text-zinc-100">{s.name}</p>
              <p class="mt-0.5 font-mono text-xs text-zinc-500">{s.branches}</p>
            </div>
          ),
        },
        { label: 'State', sort: (s) => order.indexOf(s.state), cell: (s) => <StateBadge state={s.state} label={s.stateLabel} /> },
        { label: 'Task', sort: (s) => s.task ?? '', cell: (s) => <span class="font-mono text-xs text-zinc-400">{s.task ?? ''}</span> },
        { label: 'PRs', sort: (s) => s.prs[0]?.n ?? 0, cell: (s) => <PrList prs={s.prs.map((p) => p.n)} max={2} nowrap /> },
        { label: 'Merged as', sort: (s) => commitOf(s.id) ?? '', cell: (s) => <Show when={commitOf(s.id)}>{(c) => <CommitLink sha={c()} />}</Show> },
        { label: 'Lane', sort: (s) => s.lane, cell: (s) => <span class="text-xs text-zinc-400">{s.lane}</span> },
      ]}
    />
  )
}
