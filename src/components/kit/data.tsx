import type { JSX } from '@solidjs/web'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { notes } from '~/lib/content'
import { MERGES, STACKS, STATES, stackById, type State } from '~/lib/status-data'
import { Chip, Html } from './basics'
import { CommitLink, PrList } from './links'
import { StateBadge, stateMeta } from './stack'
import { TONES, toneOf, type Tone } from './tone'

/* ---------- search box shared by the data components ---------- */

function SearchBox(props: { value: string; onInput: (v: string) => void; placeholder: string }) {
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
    <div class="space-y-2">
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
                      <button type="button" onClick={() => toggle(i())} class="inline-flex items-center gap-1 uppercase hover:text-white">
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

/** A table written as a markdown table in the page: cells arrive as rendered inline HTML. */
export type MdRow = { cells: string[]; text: string[] }
export function MdTable(props: { head: string[]; rows: MdRow[]; sortable: boolean; filter: boolean }) {
  const cols = (): Col<MdRow>[] =>
    props.head.map((label, i) => ({
      label,
      sort: props.sortable ? (r: MdRow) => (r.text[i] ?? '').toLowerCase() : undefined,
      cell: (r: MdRow) => <div class="kb-prose kb-cell" innerHTML={r.cells[i] ?? ''} />,
    }))
  return <DataTable cols={cols()} rows={props.rows} search={(r) => r.text.join(' ')} filter={props.filter} noun="rows" />
}

/* ---------- decision cards ---------- */

export type DecisionCard = { id?: string; date?: string; question?: string; choice: string; why?: string; tag?: string; text: string }

function DecisionItem(props: { card: DecisionCard }) {
  const c = () => props.card
  return (
    <article id={c().id ? c().id!.toLowerCase() : undefined} class="scroll-mt-20 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 transition-colors hover:border-zinc-700">
      <header class="flex flex-wrap items-center gap-2 text-xs">
        <Show when={c().id}>
          <span class="rounded-md bg-sky-500/10 px-1.5 py-0.5 font-mono font-semibold text-sky-300">{c().id}</span>
        </Show>
        <Show when={c().date}>
          <span class="text-zinc-500">{c().date}</span>
        </Show>
        <Show when={c().tag}>
          <Chip tone={toneOf(c().tag)} dot>
            {c().tag}
          </Chip>
        </Show>
      </header>
      <Show when={c().question}>
        <p class="mt-2 text-sm text-zinc-500">{c().question}</p>
      </Show>
      <Html html={c().choice} class={'text-[15px] text-zinc-100 ' + (c().question ? 'mt-1' : 'mt-2')} />
      <Show when={c().why}>
        <div class="mt-3 border-l-2 border-zinc-700 pl-3">
          <p class="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">Why</p>
          <Html html={c().why!} class="mt-0.5 text-sm text-zinc-400" />
        </div>
      </Show>
    </article>
  )
}

export function Decisions(props: { cards: DecisionCard[]; groupByDate: boolean }) {
  const [query, setQuery] = createSignal('')
  const [date, setDate] = createSignal('')
  const dates = () => [...new Set(props.cards.map((c) => c.date).filter((d): d is string => !!d))]
  const visible = createMemo(() => {
    const q = query().trim().toLowerCase()
    return props.cards.filter((c) => (!date() || c.date === date()) && (!q || (c.id ?? '').toLowerCase() === q || c.text.toLowerCase().includes(q)))
  })
  const groups = () => {
    const out: { date: string; cards: DecisionCard[] }[] = []
    for (const c of visible()) {
      const key = c.date ?? ''
      let g = out.find((x) => x.date === key)
      if (!g) out.push((g = { date: key, cards: [] }))
      g.cards.push(c)
    }
    return out
  }
  return (
    <div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <SearchBox value={query()} onInput={setQuery} placeholder="Filter decisions, or type an id like D9…" />
        <Show when={dates().length > 1}>
          <For each={dates()}>
            {(d) => (
              <button
                type="button"
                aria-pressed={date() === d ? 'true' : 'false'}
                onClick={() => setDate(date() === d ? '' : d)}
                class={'rounded-full border px-2.5 py-1 text-xs ' + (date() === d ? TONES.info.chip : 'border-zinc-800 text-zinc-400 hover:border-zinc-700')}
              >
                {d}
              </button>
            )}
          </For>
        </Show>
        <span class="text-xs text-zinc-500">
          {visible().length} of {props.cards.length}
        </span>
      </div>
      <Show
        when={props.groupByDate}
        fallback={
          <div class="grid gap-3">
            <For each={visible()}>{(c) => <DecisionItem card={c} />}</For>
          </div>
        }
      >
        <For each={groups()}>
          {(g) => (
            <section>
              <h3 class="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-300">
                {g.date}
                <span class="rounded-full bg-zinc-800 px-2 text-[11px] font-normal text-zinc-400">{g.cards.length}</span>
              </h3>
              <div class="grid gap-2 lg:grid-cols-2">
                <For each={g.cards}>{(c) => <DecisionItem card={c} />}</For>
              </div>
            </section>
          )}
        </For>
      </Show>
      <Show when={visible().length === 0}>
        <p class="rounded-xl border border-dashed border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">No decisions match.</p>
      </Show>
    </div>
  )
}

/* ---------- generic timeline ---------- */

export type TimelineItem = { date: string; title: string; html: string; tone?: string; commit?: string; prs?: number[] }

export function Timeline(props: { items: TimelineItem[] }) {
  return (
    <ol class="relative ml-2 border-l border-zinc-800">
      <For each={props.items}>
        {(it) => (
          <li class="relative pb-6 pl-6 last:pb-0">
            <span class={'absolute top-1.5 -left-[5px] h-2.5 w-2.5 rounded-full ring-4 ring-zinc-950 ' + TONES[toneOf(it.tone, 'info')].dot} />
            <p class="text-xs text-zinc-500">{it.date}</p>
            <p class="mt-0.5 font-medium text-zinc-100">{it.title}</p>
            <Show when={it.html}>
              <Html html={it.html} class="mt-1 text-sm text-zinc-400" />
            </Show>
            <Show when={it.commit || it.prs?.length}>
              <p class="mt-2 flex flex-wrap items-center gap-1.5">
                <Show when={it.commit}>
                  <CommitLink sha={it.commit!} />
                </Show>
                <Show when={it.prs?.length}>
                  <PrList prs={it.prs!} />
                </Show>
              </p>
            </Show>
          </li>
        )}
      </For>
    </ol>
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

export function MergeTimeline(props: { batch: 'night' | 'earlier' | 'all' }) {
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
    <div>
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
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <For each={list()}>
        {(s) => (
          <article class="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 transition-colors hover:border-zinc-700">
            <header class="flex items-center justify-between gap-2">
              <span class="font-mono text-2xl font-semibold text-white">{s.task ?? '—'}</span>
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
        { label: 'PRs', sort: (s) => s.prs[0]?.n ?? 0, cell: (s) => <PrList prs={s.prs.map((p) => p.n)} max={3} /> },
        { label: 'Merged as', sort: (s) => commitOf(s.id) ?? '', cell: (s) => <Show when={commitOf(s.id)}>{(c) => <CommitLink sha={c()} />}</Show> },
        { label: 'Lane', sort: (s) => s.lane, cell: (s) => <span class="text-xs text-zinc-400">{s.lane}</span> },
      ]}
    />
  )
}

/* ---------- dated entries, for the discussion log ---------- */

export type Entry = { id: string; date: string; title: string; tag?: string; answer?: string; text: string; blocks: unknown[] }
type Render = (blocks: any[]) => JSX.Element

export function Entries(props: { items: Entry[]; render: Render }) {
  const [query, setQuery] = createSignal('')
  let root: HTMLDivElement | undefined
  const matches = (e: Entry) => {
    const q = query().trim().toLowerCase()
    return !q || e.text.includes(q)
  }
  const shown = () => props.items.filter(matches).length
  const setAll = (open: boolean) => root?.querySelectorAll('details').forEach((d) => (d.open = open))
  return (
    <div ref={(e) => (root = e)} class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <SearchBox value={query()} onInput={setQuery} placeholder="Filter the log…" />
        <button type="button" onClick={() => setAll(true)} class="rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-700">
          Expand all
        </button>
        <button type="button" onClick={() => setAll(false)} class="rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-700">
          Collapse all
        </button>
        <span class="text-xs text-zinc-500">
          {shown()} of {props.items.length} entries
        </span>
      </div>
      <ol class="relative ml-2 border-l border-zinc-800">
        <For each={props.items}>
          {(e, i) => (
            <li id={e.id} class={'relative scroll-mt-20 pb-5 pl-6 last:pb-0 ' + (matches(e) ? '' : 'hidden')}>
              <span class="absolute top-4 -left-[5px] h-2.5 w-2.5 rounded-full bg-sky-400 ring-4 ring-zinc-950" />
              <details open={i() < 2} class="group rounded-xl border border-zinc-800 bg-zinc-900/40 open:bg-zinc-900/60">
                <summary class="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 marker:content-none">
                  <span class="text-zinc-500 transition-transform group-open:rotate-90">›</span>
                  <Show when={e.date}>
                    <span class="font-mono text-xs text-sky-300">{e.date}</span>
                  </Show>
                  <span class="min-w-0 flex-1 font-medium text-zinc-100">{e.title}</span>
                </summary>
                <div class="border-t border-zinc-800/80 px-4 py-3">
                  {props.render(e.blocks)}
                </div>
              </details>
            </li>
          )}
        </For>
      </ol>
    </div>
  )
}

/* ---------- question cards: a collapsible card per question, with its answer in the summary ---------- */

export function QCards(props: { items: Entry[]; render: Render }) {
  const [query, setQuery] = createSignal('')
  const [tag, setTag] = createSignal('')
  let root: HTMLDivElement | undefined
  const tags = () => [...new Set(props.items.map((i) => i.tag).filter((t): t is string => !!t))]
  const count = (t: string) => props.items.filter((i) => i.tag === t).length
  const matches = (e: Entry) => (!tag() || e.tag === tag()) && (!query().trim() || e.text.includes(query().trim().toLowerCase()))
  const setAll = (open: boolean) => root?.querySelectorAll('details').forEach((d) => (d.open = open))
  return (
    <div ref={(e) => (root = e)} class="space-y-3">
      <div class="flex flex-wrap items-center gap-2">
        <SearchBox value={query()} onInput={setQuery} placeholder="Filter the questions…" />
        <For each={tags()}>
          {(t) => (
            <button
              type="button"
              aria-pressed={tag() === t ? 'true' : 'false'}
              onClick={() => setTag(tag() === t ? '' : t)}
              class={'rounded-full border px-2.5 py-1 text-xs ' + (tag() === t ? TONES[toneOf(t)].chip : 'border-zinc-800 text-zinc-400 hover:border-zinc-700')}
            >
              {t} <span class="text-zinc-500">{count(t)}</span>
            </button>
          )}
        </For>
        <button type="button" onClick={() => setAll(true)} class="rounded-lg border border-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:border-zinc-700">
          Expand all
        </button>
        <button type="button" onClick={() => setAll(false)} class="rounded-lg border border-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:border-zinc-700">
          Collapse all
        </button>
      </div>
      <For each={props.items}>
        {(e) => (
          <details id={e.id} class={'group scroll-mt-20 rounded-xl border border-zinc-800 bg-zinc-900/40 open:bg-zinc-900/60 ' + (matches(e) ? '' : 'hidden')}>
            <summary class="flex cursor-pointer list-none items-start gap-3 px-4 py-3 marker:content-none">
              <span class="mt-0.5 text-zinc-500 transition-transform group-open:rotate-90">›</span>
              <span class="min-w-0 flex-1">
                <span class="block font-medium text-zinc-100">{e.title}</span>
                <Show when={e.answer}>
                  <span class="mt-0.5 block text-sm text-zinc-400">{e.answer}</span>
                </Show>
              </span>
              <Show when={e.tag}>
                <Chip tone={toneOf(e.tag)} dot>
                  {e.tag}
                </Chip>
              </Show>
            </summary>
            <div class="border-t border-zinc-800/80 px-4 py-2">{props.render(e.blocks)}</div>
          </details>
        )}
      </For>
    </div>
  )
}
