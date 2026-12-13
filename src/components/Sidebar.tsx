import { Link } from '@tanstack/solid-router'
import { For } from 'solid-js'
import { Collapsible } from '@subf/ui/collapsible'
import { SECTIONS, notesIn } from '~/lib/content'
import { JumpDialog } from './JumpDialog'

export function Sidebar() {
  return (
    <nav class="flex h-full flex-col gap-6 px-4 py-6">
      <Link to="/" class="block">
        <p class="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Nieve</p>
        <p class="text-lg font-semibold text-zinc-100">Runtime knowledge base</p>
      </Link>
      <JumpDialog />
      <For each={SECTIONS}>
        {(section) => (
          <Collapsible.Root defaultOpen class="group">
            <Collapsible.Trigger class="flex w-full items-center justify-between rounded-md px-2 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:bg-zinc-800/60">
              {section.label}
              <span class="transition-transform group-data-[open]:rotate-90">›</span>
            </Collapsible.Trigger>
            <Collapsible.Panel class="mt-1 flex flex-col gap-0.5">
              <For each={notesIn(section.id)}>
                {(note) => (
                  <Link
                    to="/notes/$slug"
                    params={{ slug: note.slug }}
                    class="rounded-md px-2 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800/60 hover:text-white"
                    activeProps={{ class: 'bg-zinc-800 text-white' }}
                  >
                    {note.title}
                  </Link>
                )}
              </For>
            </Collapsible.Panel>
          </Collapsible.Root>
        )}
      </For>
      <p class="mt-auto text-xs leading-relaxed text-zinc-500">
        Notes live in <code>content/</code> as markdown. Add a file and it shows up here.
      </p>
    </nav>
  )
}
