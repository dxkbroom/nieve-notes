import { Link } from '@tanstack/solid-router'
import { For, Show } from 'solid-js'
import type { Note } from '~/lib/content.ts'
import { ancestorIds, folderAnchor, folderLabel, tabOfNote } from '~/lib/nav.ts'

const Sep = () => <span class="text-zinc-700">/</span>

export function Breadcrumbs(props: { note: Note }) {
  const tab = () => tabOfNote(props.note)
  const folders = () => ancestorIds(props.note).map((id, i) => ({ id, label: folderLabel(props.note.folder[i]) }))
  return (
    <nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-500">
      <Link to="/" class="hover:text-zinc-200">Notes</Link>
      <Show when={tab()}>
        <Sep />
        <Link to="/section/$id" params={{ id: tab()!.id }} class="hover:text-zinc-200">{tab()!.label}</Link>
        <For each={folders()}>
          {(f) => (
            <>
              <Sep />
              <Link to="/section/$id" params={{ id: tab()!.id }} hash={folderAnchor(f.id)} class="hover:text-zinc-200">{f.label}</Link>
            </>
          )}
        </For>
      </Show>
      <Sep />
      <span class="max-w-[28ch] truncate text-zinc-300 sm:max-w-none">{props.note.label}</span>
    </nav>
  )
}

