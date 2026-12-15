import { Link } from '@tanstack/solid-router'
import { Show } from 'solid-js'
import type { Note } from '~/lib/content.ts'
import { neighbours } from '~/lib/nav.ts'

/** Previous and next page within the section, in sidebar order. */
export function PageNav(props: { note: Note }) {
  const nb = () => neighbours(props.note)
  const card = 'group block h-full rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 transition-colors hover:border-sky-700'
  return (
    <nav aria-label="Pager" class="mt-14 grid gap-3 border-t border-zinc-800 pt-8 sm:grid-cols-2">
      <div>
        <Show when={nb().prev}>
          <Link to="/notes/$slug" params={{ slug: nb().prev!.slug }} class={card}>
            <span class="text-xs text-zinc-500">← Previous</span>
            <span class="mt-1 block truncate font-medium text-zinc-100 group-hover:text-sky-300">{nb().prev!.label}</span>
          </Link>
        </Show>
      </div>
      <div>
        <Show when={nb().next}>
          <Link to="/notes/$slug" params={{ slug: nb().next!.slug }} class={card + ' text-right'}>
            <span class="text-xs text-zinc-500">Next →</span>
            <span class="mt-1 block truncate font-medium text-zinc-100 group-hover:text-sky-300">{nb().next!.label}</span>
          </Link>
        </Show>
      </div>
    </nav>
  )
}

