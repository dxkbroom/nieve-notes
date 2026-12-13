import { For, Show, createMemo, createSignal } from 'solid-js'
import { LANES, MAIN, NEXT, REPO, STACKS, STATES, UPDATED, type Stack, type State } from '~/lib/status-data'

const meta = (s: State) => STATES.find((x) => x.id === s)!

function Badge(props: { state: State; label: string }) {
  return (
    <span class={'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ' + meta(props.state).chip}>
      <span class={'h-1.5 w-1.5 rounded-full ' + meta(props.state).dot} />
      {props.label}
    </span>
  )
}

function StackCard(props: { stack: Stack; open: boolean; toggle: () => void }) {
  const s = () => props.stack
  return (
    <li class="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40 transition-colors hover:border-zinc-700">
      <button
        type="button"
        onClick={props.toggle}
        aria-expanded={props.open ? 'true' : 'false'}
        class="flex w-full items-start gap-3 px-4 py-3 text-left"
      >
        <span class={'mt-2 h-2.5 w-2.5 shrink-0 rounded-full ' + meta(s().state).dot} />
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-center gap-2">
            <span class="font-medium text-zinc-100">{s().name}</span>
            <Badge state={s().state} label={s().stateLabel} />
            <Show when={s().task}>
              <span class="rounded border border-zinc-700 px-1.5 text-[11px] text-zinc-400">task {s().task}</span>
            </Show>
          </span>
          <span class="mt-1 block truncate font-mono text-xs text-zinc-500">{s().branches}</span>
          <span class="mt-2 block h-1 w-full overflow-hidden rounded-full bg-zinc-800">
            <span class={'block h-full rounded-full transition-all ' + meta(s().state).bar} style={{ width: Math.round(s().progress * 100) + '%' }} />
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
            <For each={s().prs}>
              {(pr) => (
                <a
                  href={REPO + '/pull/' + pr.n}
                  target="_blank"
                  rel="noreferrer"
                  class="rounded border border-zinc-700 px-1.5 py-0.5 text-sky-400 hover:border-sky-600"
                >
                  #{pr.n}
                </a>
              )}
            </For>
          </div>
        </div>
      </Show>
    </li>
  )
}

export function StatusBoard() {
  const [filter, setFilter] = createSignal<State | 'all'>('all')
  const [query, setQuery] = createSignal('')
  const [view, setView] = createSignal<'stacks' | 'lanes'>('stacks')
  const [open, setOpen] = createSignal<Record<string, boolean>>({})

  const count = (s: State) => STACKS.filter((x) => x.state === s).length
  const shipped = STACKS.filter((x) => x.state !== 'deferred')
  const mergedCount = () => shipped.filter((x) => x.state === 'merged').length

  const visible = createMemo(() => {
    const q = query().trim().toLowerCase()
    return STACKS.filter((s) => filter() === 'all' || s.state === filter()).filter(
      (s) => !q || [s.name, s.branches, s.summary, s.next, s.lane, s.task ?? '', s.prs.map((p) => '#' + p.n).join(' ')].join(' ').toLowerCase().includes(q),
    )
  })

  const allOpen = () => visible().length > 0 && visible().every((s) => open()[s.id])
  const toggleAll = () => {
    const value = !allOpen()
    setOpen((o) => ({ ...o, ...Object.fromEntries(visible().map((s) => [s.id, value])) }))
  }

  return (
    <div class="space-y-8">
      <section class="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 p-5">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="text-sm text-zinc-400">
            Updated {UPDATED}. <span class="font-mono text-zinc-300">main</span> is at{' '}
            <a href={REPO + '/commit/' + MAIN} target="_blank" rel="noreferrer" class="font-mono text-sky-400 hover:underline">
              {MAIN}
            </a>
            .
          </p>
          <p class="text-sm text-zinc-300">
            <span class="text-lg font-semibold text-white">{mergedCount()}</span> of {shipped.length} stacks merged
          </p>
        </div>
        <div class="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-zinc-800">
          <For each={STATES.filter((x) => x.id !== 'deferred')}>
            {(st) => (
              <Show when={count(st.id) > 0}>
                <button
                  type="button"
                  title={st.label + ': ' + count(st.id)}
                  onClick={() => setFilter(filter() === st.id ? 'all' : st.id)}
                  class={'h-full transition-opacity hover:opacity-80 ' + st.bar + (filter() !== 'all' && filter() !== st.id ? ' opacity-30' : '')}
                  style={{ width: (count(st.id) / shipped.length) * 100 + '%' }}
                />
              </Show>
            )}
          </For>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <For each={STATES}>
            {(st) => (
              <button
                type="button"
                onClick={() => setFilter(filter() === st.id ? 'all' : st.id)}
                aria-pressed={filter() === st.id ? 'true' : 'false'}
                class={
                  'rounded-xl border px-3 py-2 text-left transition-colors ' +
                  (filter() === st.id ? st.chip : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700')
                }
              >
                <span class="flex items-center gap-1.5 text-xs text-zinc-400">
                  <span class={'h-2 w-2 rounded-full ' + st.dot} />
                  {st.label}
                </span>
                <span class="mt-1 block text-2xl font-semibold text-white">{count(st.id)}</span>
              </button>
            )}
          </For>
        </div>
      </section>

      <section class="rounded-xl border border-sky-900/60 bg-sky-950/20 px-4 py-3 text-sm text-zinc-300">
        <span class="font-medium text-sky-300">Cursor is working on five tasks.</span> Overnight on Dec 12 and 13 the planner merged
        all 21 of its earlier draft PRs. At 1:12 AM Cursor acknowledged that and started 008 host operations, 009 VM run (with the
        flaky fusevm test fix first), 014 library methods, 015 formatter and 016 test equality, each from a fresh origin/main.
        No new PRs are open yet. See the <a href="/notes/tldr" class="text-sky-400 hover:underline">TL;DR</a>.
      </section>

      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-lg border border-zinc-800 p-0.5 text-sm">
          <For each={['stacks', 'lanes'] as const}>
            {(v) => (
              <button
                type="button"
                onClick={() => setView(v)}
                class={'rounded-md px-3 py-1 capitalize ' + (view() === v ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200')}
              >
                {v}
              </button>
            )}
          </For>
        </div>
        <Show when={view() === 'stacks'}>
          <input
            type="search"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
            placeholder="Search stacks, branches, PRs, tasks…"
            class="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-sky-600"
          />
          <button type="button" onClick={toggleAll} class="rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-700">
            {allOpen() ? 'Collapse all' : 'Expand all'}
          </button>
          <Show when={filter() !== 'all' || query() !== ''}>
            <button
              type="button"
              onClick={() => {
                setFilter('all')
                setQuery('')
              }}
              class="rounded-lg px-2 py-1.5 text-sm text-zinc-400 hover:text-white"
            >
              Clear
            </button>
          </Show>
        </Show>
      </div>

      <Show
        when={view() === 'stacks'}
        fallback={
          <div class="grid gap-3 sm:grid-cols-2">
            <For each={LANES}>
              {(lane) => (
                <div class="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono text-sm font-semibold text-zinc-100">{lane.name}</span>
                    <Badge state={lane.state} label={lane.stateLabel} />
                  </div>
                  <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt class="text-zinc-500">Worktree</dt>
                    <dd class="font-mono text-zinc-300">{lane.worktree}</dd>
                    <dt class="text-zinc-500">Branches</dt>
                    <dd class="font-mono text-zinc-300">{lane.prefixes}</dd>
                    <dt class="text-zinc-500">Tasks</dt>
                    <dd class="text-zinc-300">{lane.tasks}</dd>
                  </dl>
                  <p class="mt-3 text-sm text-zinc-400">{lane.note}</p>
                </div>
              )}
            </For>
          </div>
        }
      >
        <div>
          <p class="mb-2 text-xs text-zinc-500">
            Showing {visible().length} of {STACKS.length} stacks. Click a stack for details.
          </p>
          <ul class="space-y-2">
            <For each={visible()} fallback={<li class="rounded-xl border border-dashed border-zinc-800 px-4 py-6 text-center text-sm text-zinc-500">No stacks match.</li>}>
              {(s) => <StackCard stack={s} open={!!open()[s.id]} toggle={() => setOpen((o) => ({ ...o, [s.id]: !o[s.id] }))} />}
            </For>
          </ul>
        </div>
      </Show>

      <section>
        <h2 class="border-b border-zinc-800 pb-2 text-xl font-semibold text-white">Next</h2>
        <ol class="mt-4 space-y-3">
          <For each={NEXT}>
            {(step, i) => (
              <li class="flex gap-3 text-sm text-zinc-300">
                <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-700 text-xs text-zinc-300">{i() + 1}</span>
                <span class="pt-0.5">{step}</span>
              </li>
            )}
          </For>
        </ol>
        <p class="mt-6 text-sm text-zinc-500">
          The plan behind this page is on{' '}
          <a href="/notes/ship-plan" class="text-sky-400 hover:underline">
            Ship plan
          </a>
          .
        </p>
      </section>
    </div>
  )
}
