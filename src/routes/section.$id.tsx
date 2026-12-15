import { createFileRoute, notFound } from '@tanstack/solid-router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { Link } from '@tanstack/solid-router'
import { NoteRow } from '~/components/NoteRow.tsx'
import { SearchBox } from '~/components/kit/data.tsx'
import { Stat, StatTiles } from '~/components/kit/index.tsx'
import type { Note } from '~/lib/content.ts'
import { folderAnchor, pinnedOf, tabById, treeOf, type FolderNode, type Tab, type TreeNode } from '~/lib/nav.ts'

export const Route = createFileRoute('/section/$id')({
  loader: ({ params }) => {
    const tab = tabById(params.id)
    if (!tab) throw notFound()
    return tab.id
  },
  head: ({ params }) => ({
    meta: [{ title: (tabById(params.id)?.label ?? 'Section') + ' · Nieve notes' }],
  }),
  component: SectionPage,
})

function pagesIn(nodes: TreeNode[]): Note[] {
  return nodes.flatMap((n) => (n.type === 'page' ? [n.note] : pagesIn(n.children)))
}

function SectionPage() {
  const params = Route.useParams()
  const tab = () => tabById(params().id) as Tab
  const loose = () => treeOf(tab()).flatMap((n) => (n.type === 'page' ? [n.note] : []))
  const folders = () => treeOf(tab()).filter((n): n is FolderNode => n.type === 'folder')
  const pinned = () => pinnedOf(tab())
  const total = () => pinned().length + loose().length + folders().reduce((n, f) => n + f.count, 0)
  const [query, setQuery] = createSignal('')
  const hit = (n: Note) => {
    const q = query().trim().toLowerCase()
    return !q || [n.title, n.label, n.summary, n.status, n.lane].join(' ').toLowerCase().includes(q)
  }
  const pinnedHits = createMemo(() => pinned().filter(hit))
  const looseHits = createMemo(() => loose().filter(hit))
  const folderHits = createMemo(() => folders().map((f) => ({ f, notes: pagesIn(f.children).filter(hit) })).filter((x) => x.notes.length > 0))
  const matches = () => pinnedHits().length + looseHits().length + folderHits().reduce((n, x) => n + x.notes.length, 0)
  const everyNote = () => [...pinned(), ...loose(), ...folders().flatMap((f) => pagesIn(f.children))]
  const statusCounts = () => {
    const by = new Map<string, number>()
    for (const n of everyNote()) if (n.status) by.set(n.status, (by.get(n.status) ?? 0) + 1)
    return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2)
  }
  const newest = () => everyNote().map((n) => n.updated).filter(Boolean).sort().at(-1) ?? ''
  const minutes = () => Math.max(1, Math.round(everyNote().reduce((n, x) => n + x.words, 0) / 220))
  return (
    <div class="mx-auto max-w-5xl px-5 py-10 lg:px-10">
      <nav class="text-[13px] text-zinc-500">
        <Link to="/" class="hover:text-zinc-200">Notes</Link> <span class="text-zinc-700">/</span>{' '}
        <span class="text-zinc-300">{tab().label}</span>
      </nav>
      <p class="mt-6 text-xs tracking-[0.25em] text-sky-400 uppercase">Section</p>
      <h1 class="mt-2 text-3xl font-semibold tracking-tight text-zinc-100">{tab().label}</h1>
      <p class="mt-3 max-w-2xl leading-relaxed text-zinc-400">{tab().blurb}</p>

      <div class="mt-6">
        <StatTiles cols={2 + statusCounts().length}>
          <Stat label="Pages" value={total()} hint={folders().length > 0 ? 'in ' + folders().length + ' folders' : 'in this section'} />
          <For each={statusCounts()}>{([status, n]) => <Stat label={status} value={n} hint="pages" tone={status} />}</For>
          <Stat label="Reading time" value={minutes() + ' min'} hint={newest() ? 'latest update ' + newest() : undefined} />
        </StatTiles>
      </div>

      <div class="mt-6 flex items-center gap-3">
        <SearchBox value={query()} onInput={setQuery} placeholder={'Filter ' + tab().label + ' pages…'} />
        <Show when={query().trim()}>
          <span class="text-xs text-zinc-500">{matches()} of {total()} pages</span>
        </Show>
      </div>

      <Show when={folders().length > 0 && !query().trim()}>
        <div class="mt-6 flex flex-wrap gap-2">
          <For each={folders()}>
            {(f) => (
              <a href={'#' + folderAnchor(f.id)} class="rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400 hover:border-sky-700 hover:text-sky-300">
                {f.label} <span class="text-zinc-600">{f.count}</span>
              </a>
            )}
          </For>
        </div>
      </Show>

      <Show when={pinnedHits().length > 0}>
        <h2 class="mt-10 mb-3 text-sm font-semibold tracking-wider text-zinc-500 uppercase">Start here</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <For each={pinnedHits()}>{(n) => <NoteRow note={n} />}</For>
        </div>
      </Show>

      <Show when={looseHits().length > 0}>
        <h2 class="mt-10 mb-3 text-sm font-semibold tracking-wider text-zinc-500 uppercase">
          {folders().length > 0 ? 'Top-level notes' : 'Pages'}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <For each={looseHits()}>{(n) => <NoteRow note={n} />}</For>
        </div>
      </Show>

      <Show when={query().trim() && matches() === 0}>
        <p class="mt-12 rounded-xl border border-dashed border-zinc-800 px-4 py-10 text-center text-sm text-zinc-500">No pages match.</p>
      </Show>

      <For each={folderHits()}>
        {({ f, notes }) => (
          <section id={folderAnchor(f.id)} class="mt-12 scroll-mt-20">
            <div class="mb-3 flex items-baseline justify-between gap-4 border-b border-zinc-800 pb-2">
              <h2 class="text-xl font-semibold text-zinc-100">{f.label}</h2>
              <span class="text-xs text-zinc-500">{notes.length} pages</span>
            </div>
            <Show when={f.blurb}>
              <p class="mb-4 text-sm text-zinc-500">{f.blurb}</p>
            </Show>
            <div class="grid gap-3 sm:grid-cols-2">
              <For each={notes}>{(n) => <NoteRow note={n} />}</For>
            </div>
          </section>
        )}
      </For>
    </div>
  )
}

