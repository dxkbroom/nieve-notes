import { Link, createFileRoute, notFound } from '@tanstack/solid-router'
import { For, Show } from 'solid-js'
import { Markdown } from '~/components/Markdown'
import { StatusBoard } from '~/components/StatusBoard'
import { noteBySlug, sectionLabel } from '~/lib/content'

export const Route = createFileRoute('/notes/$slug')({
  loader: ({ params }) => {
    const note = noteBySlug(params.slug)
    if (!note) throw notFound()
    return note
  },
  head: ({ loaderData }) => ({
    meta: [{ title: (loaderData?.title ?? 'Note') + ' · Nieve runtime KB' }],
  }),
  component: NotePage,
})

function NotePage() {
  const note = Route.useLoaderData()
  return (
    <div class="mx-auto flex max-w-6xl gap-10 px-6 py-10">
      <div class="min-w-0 flex-1">
        <Link to="/" class="text-xs text-zinc-500 hover:text-zinc-300">← Index</Link>
        <header class="mt-4 border-b border-zinc-800 pb-6">
          <p class="text-xs uppercase tracking-[0.2em] text-sky-400">{sectionLabel(note().section)}</p>
          <h1 class="mt-2 text-3xl font-semibold text-white">{note().title}</h1>
          <p class="mt-3 text-zinc-400">{note().summary}</p>
          <p class="mt-3 flex gap-3 text-xs text-zinc-500">
            <span class="rounded-full border border-zinc-700 px-2 py-0.5">{note().status}</span>
            <Show when={note().updated}>
              <span>updated {note().updated}</span>
            </Show>
          </p>
        </header>
        <div class="mt-8">
          <Show when={note().slug === 'status'} fallback={<Markdown html={note().html} />}>
            <StatusBoard />
          </Show>
        </div>
      </div>
      <Show when={note().headings.length > 0}>
        <aside class="sticky top-10 hidden h-fit w-56 shrink-0 lg:block">
          <p class="text-xs font-semibold uppercase tracking-wider text-zinc-500">On this page</p>
          <ul class="mt-3 space-y-1.5 text-sm">
            <For each={note().headings}>
              {(h) => (
                <li class={h.depth === 3 ? 'pl-3' : ''}>
                  <a href={'#' + h.id} class="text-zinc-400 hover:text-white">{h.text}</a>
                </li>
              )}
            </For>
          </ul>
        </aside>
      </Show>
    </div>
  )
}
