import { createFileRoute, notFound } from '@tanstack/solid-router'
import { Show } from 'solid-js'
import { Breadcrumbs } from '~/components/Breadcrumbs'
import { Markdown } from '~/components/Markdown'
import { PageNav } from '~/components/PageNav'
import { StatusBoard } from '~/components/StatusBoard'
import { Toc } from '~/components/Toc'
import { noteBySlug } from '~/lib/content'
import { statusChip } from '~/lib/ui'

export const Route = createFileRoute('/notes/$slug')({
  loader: ({ params }) => {
    const note = noteBySlug(params.slug)
    if (!note) throw notFound()
    return note
  },
  head: ({ loaderData }) => ({
    meta: [{ title: (loaderData?.title ?? 'Note') + ' · Nieve notes' }],
  }),
  component: NotePage,
})

function NotePage() {
  const note = Route.useLoaderData()
  const dashboard = () => note().slug === 'status'
  const hasToc = () => !dashboard() && note().headings.length > 1
  const minutes = () => Math.max(1, Math.round(note().words / 220))
  return (
    <div class="mx-auto flex max-w-[68rem] gap-12 px-5 py-8 lg:px-10">
      <div class={'min-w-0 flex-1 ' + (dashboard() ? '' : 'max-w-3xl')}>
        <Breadcrumbs note={note()} />
        <header class="mt-5 border-b border-zinc-800 pb-6">
          <h1 class="text-3xl leading-tight font-semibold tracking-tight text-white">{note().title}</h1>
          <Show when={note().summary}>
            <p class="mt-3 text-lg leading-relaxed text-zinc-400">{note().summary}</p>
          </Show>
          <p class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-zinc-500">
            <Show when={note().status}>
              <span class={'rounded-full border px-2 py-0.5 ' + statusChip(note().status)}>{note().status}</span>
            </Show>
            <Show when={note().lane}>
              <span class="rounded-full border border-zinc-700 px-2 py-0.5">lane {note().lane}</span>
            </Show>
            <Show when={note().updated}>
              <span>updated {note().updated}</span>
            </Show>
            <Show when={!dashboard()}>
              <span>{minutes()} min read</span>
            </Show>
          </p>
        </header>

        <Show when={hasToc()}>
          <details class="group mt-6 rounded-xl border border-zinc-800 bg-zinc-900/40 xl:hidden">
            <summary class="cursor-pointer list-none px-4 py-2.5 text-sm text-zinc-300 marker:content-none">
              On this page <span class="text-zinc-600">· {note().headings.length} sections</span>
            </summary>
            <div class="px-4 pb-3">
              <Toc headings={note().headings} slug={note().slug} />
            </div>
          </details>
        </Show>

        <div class="mt-8">
          <Show when={dashboard()} fallback={<Markdown html={note().html} />}>
            <StatusBoard />
          </Show>
        </div>

        <PageNav note={note()} />
        <p class="mt-8 text-xs text-zinc-600">
          Source: <code class="text-zinc-500">content/{note().path}.md</code>
        </p>
      </div>
      <Show when={hasToc()}>
        <aside class="hidden w-56 shrink-0 xl:block">
          <div class="kb-scroll sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto">
            <p class="mb-3 text-xs font-semibold tracking-wider text-zinc-500 uppercase">On this page</p>
            <Toc headings={note().headings} slug={note().slug} />
          </div>
        </aside>
      </Show>
    </div>
  )
}

