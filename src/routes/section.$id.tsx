import { createFileRoute, notFound } from '@tanstack/solid-router'
import { For, Show } from 'solid-js'
import { Link } from '@tanstack/solid-router'
import { NoteRow } from '~/components/NoteRow'
import type { Note } from '~/lib/content'
import { folderAnchor, pinnedOf, tabById, treeOf, type FolderNode, type Tab, type TreeNode } from '~/lib/nav'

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
  return (
    <div class="mx-auto max-w-5xl px-5 py-10 lg:px-10">
      <nav class="text-[13px] text-zinc-500">
        <Link to="/" class="hover:text-zinc-200">Notes</Link> <span class="text-zinc-700">/</span>{' '}
        <span class="text-zinc-300">{tab().label}</span>
      </nav>
      <p class="mt-6 text-xs tracking-[0.25em] text-sky-400 uppercase">Section</p>
      <h1 class="mt-2 text-3xl font-semibold tracking-tight text-white">{tab().label}</h1>
      <p class="mt-3 max-w-2xl leading-relaxed text-zinc-400">{tab().blurb}</p>
      <p class="mt-3 text-xs text-zinc-500">{total()} pages</p>

      <Show when={folders().length > 0}>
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

      <Show when={pinned().length > 0}>
        <h2 class="mt-10 mb-3 text-sm font-semibold tracking-wider text-zinc-500 uppercase">Start here</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <For each={pinned()}>{(n) => <NoteRow note={n} />}</For>
        </div>
      </Show>

      <Show when={loose().length > 0}>
        <h2 class="mt-10 mb-3 text-sm font-semibold tracking-wider text-zinc-500 uppercase">
          {folders().length > 0 ? 'Top-level notes' : 'Pages'}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <For each={loose()}>{(n) => <NoteRow note={n} />}</For>
        </div>
      </Show>

      <For each={folders()}>
        {(f) => (
          <section id={folderAnchor(f.id)} class="mt-12 scroll-mt-20">
            <div class="mb-3 flex items-baseline justify-between gap-4 border-b border-zinc-800 pb-2">
              <h2 class="text-xl font-semibold text-white">{f.label}</h2>
              <span class="text-xs text-zinc-500">{f.count} pages</span>
            </div>
            <Show when={f.blurb}>
              <p class="mb-4 text-sm text-zinc-500">{f.blurb}</p>
            </Show>
            <div class="grid gap-3 sm:grid-cols-2">
              <For each={pagesIn(f.children)}>{(n) => <NoteRow note={n} />}</For>
            </div>
          </section>
        )}
      </For>
    </div>
  )
}

