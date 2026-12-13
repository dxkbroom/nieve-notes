import { Link, createFileRoute } from '@tanstack/solid-router'
import { For, Show } from 'solid-js'
import { notes } from '~/lib/content'
import { TABS, countIn, treeOf, type FolderNode, type Tab } from '~/lib/nav'
import { STACKS, STATES, UPDATED } from '~/lib/status-data'
import { setSearchOpen } from '~/lib/ui'

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: 'Nieve notes' }] }),
  component: Home,
})

const QUESTIONS = [
  ['What should the Nieve IR look like?', 'nieve-ir'],
  ['How does FuseVM work, and how would Nieve target it?', 'fusevm'],
  ['How do we make Nieve embeddable with a Monty-like API?', 'embedding-api'],
  ['Where does control pass between the host and Nieve?', 'host-boundary'],
  ['How do async, tasks and channels work?', 'async-concurrency'],
  ['How do hosts implement declared Nieve operations, streams included?', 'host-operations'],
  ['What does nieve run look like, and how does main become a CLI?', 'nieve-run'],
  ['Can Nieve be a shell language?', 'shell-language'],
] as const

function SectionCard(props: { tab: Tab }) {
  const folders = () => treeOf(props.tab).filter((n): n is FolderNode => n.type === 'folder')
  const first = () => notes.find((n) => n.slug === props.tab.start)
  return (
    <div class="flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 transition-colors hover:border-zinc-700">
      <Link to="/section/$id" params={{ id: props.tab.id }} class="group">
        <h3 class="flex items-center justify-between text-lg font-semibold text-white group-hover:text-sky-300">
          {props.tab.label}
          <span class="text-sm font-normal text-zinc-500">{countIn(props.tab)} pages →</span>
        </h3>
      </Link>
      <p class="mt-2 text-sm leading-relaxed text-zinc-400">{props.tab.blurb}</p>
      <ul class="mt-4 flex flex-wrap gap-1.5">
        <For each={folders()}>
          {(f) => (
            <li class="rounded-full border border-zinc-800 px-2.5 py-0.5 text-xs text-zinc-400">
              {f.label} <span class="text-zinc-600">{f.count}</span>
            </li>
          )}
        </For>
      </ul>
      <Show when={first()}>
        <Link
          to="/notes/$slug"
          params={{ slug: props.tab.start }}
          class="mt-auto pt-5 text-sm text-sky-400 hover:underline"
        >
          Start with: {first()!.label}
        </Link>
      </Show>
    </div>
  )
}

function Home() {
  const counts = () => STATES.map((s) => ({ ...s, n: STACKS.filter((x) => x.state === s.id).length })).filter((s) => s.n > 0)
  return (
    <div class="mx-auto max-w-5xl px-5 py-12 lg:px-10">
      <p class="text-xs tracking-[0.25em] text-sky-400 uppercase">Nieve</p>
      <h1 class="mt-2 text-4xl font-semibold tracking-tight text-white">Nieve notes</h1>
      <p class="mt-4 max-w-2xl leading-relaxed text-zinc-400">
        Everything written down around the Nieve language, in one place and outside the repo: the runtime knowledge base,
        the language design notes, and the Cursor handoff that keeps the shipping work moving. Pick a section, or press{' '}
        <button type="button" onClick={() => setSearchOpen(true)} class="rounded border border-zinc-700 px-1.5 py-0.5 text-xs text-zinc-300 hover:border-sky-600">
          Ctrl K
        </button>{' '}
        to search.
      </p>

      <Link
        to="/notes/$slug"
        params={{ slug: 'status' }}
        class="group mt-10 block rounded-2xl border border-sky-900/60 bg-gradient-to-br from-sky-950/40 to-zinc-900/40 p-6 transition-colors hover:border-sky-600"
      >
        <p class="text-xs font-semibold tracking-wider text-sky-400 uppercase">Start here</p>
        <h2 class="mt-1 flex items-center justify-between text-2xl font-semibold text-white group-hover:text-sky-200">
          Current status
          <span class="text-base font-normal text-sky-400">Open the dashboard →</span>
        </h2>
        <p class="mt-2 text-sm text-zinc-400">Where every PR stack stands right now, with filters, lanes and the next steps. Updated {UPDATED}.</p>
        <div class="mt-4 flex h-2 overflow-hidden rounded-full bg-zinc-800">
          <For each={counts()}>{(s) => <span class={s.bar} style={{ width: (s.n / STACKS.length) * 100 + '%' }} />}</For>
        </div>
        <ul class="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-400">
          <For each={counts()}>
            {(s) => (
              <li class="flex items-center gap-1.5">
                <span class={'h-2 w-2 rounded-full ' + s.dot} />
                {s.n} {s.label.toLowerCase()}
              </li>
            )}
          </For>
        </ul>
      </Link>

      <h2 class="mt-12 mb-4 text-sm font-semibold tracking-wider text-zinc-500 uppercase">Sections</h2>
      <div class="grid gap-4 md:grid-cols-3">
        <For each={TABS}>{(t) => <SectionCard tab={t} />}</For>
      </div>

      <h2 class="mt-12 mb-4 text-sm font-semibold tracking-wider text-zinc-500 uppercase">The runtime questions</h2>
      <ol class="grid gap-3 sm:grid-cols-2">
        <For each={QUESTIONS}>
          {(q, i) => (
            <li>
              <Link
                to="/notes/$slug"
                params={{ slug: q[1] }}
                class="block h-full rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 transition-colors hover:border-sky-700"
              >
                <span class="text-xs text-zinc-500">Q{i() + 1}</span>
                <span class="mt-1 block text-zinc-100">{q[0]}</span>
              </Link>
            </li>
          )}
        </For>
      </ol>
    </div>
  )
}

