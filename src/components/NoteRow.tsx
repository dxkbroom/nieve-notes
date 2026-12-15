import { Link } from '@tanstack/solid-router'
import { Show } from 'solid-js'
import type { Note } from '~/lib/content.ts'
import { statusChip } from '~/lib/ui.ts'

/** A compact card for one note, used on the home and section pages. */
export function NoteRow(props: { note: Note }) {
  return (
    <Link
      to="/notes/$slug"
      params={{ slug: props.note.slug }}
      class="group flex h-full flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-3.5 transition-colors hover:border-sky-700 hover:bg-zinc-900/80"
    >
      <span class="flex items-start justify-between gap-3">
        <span class="font-medium text-zinc-100 group-hover:text-sky-300">{props.note.label}</span>
        <span class="flex shrink-0 gap-1.5">
          <Show when={props.note.lane}>
            <span class="rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400">{props.note.lane}</span>
          </Show>
          <Show when={props.note.status}>
            <span class={'rounded-full border px-2 py-0.5 text-[11px] ' + statusChip(props.note.status)}>{props.note.status}</span>
          </Show>
        </span>
      </span>
      <Show when={props.note.summary}>
        <span class="mt-1.5 line-clamp-2 text-sm leading-snug text-zinc-500">{props.note.summary}</span>
      </Show>
    </Link>
  )
}

