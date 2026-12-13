import { Link } from '@tanstack/solid-router'
import { For, createSignal } from 'solid-js'
import { Dialog } from '@subf/ui/dialog'
import { notes } from '~/lib/content'

export function JumpDialog() {
  const [open, setOpen] = createSignal(false)
  const [query, setQuery] = createSignal('')
  const matches = () => {
    const q = query().toLowerCase()
    return notes.filter((n) => !q || (n.title + ' ' + n.summary).toLowerCase().includes(q))
  }
  return (
    <Dialog.Root open={open()} onOpenChange={(value) => setOpen(value)}>
      <Dialog.Trigger class="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-left text-sm text-zinc-400 hover:border-zinc-700">
        Jump to a note…
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop class="fixed inset-0 bg-black/60 transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Viewport class="fixed inset-0 flex items-start justify-center p-4 pt-24">
          <Dialog.Popup class="w-full max-w-lg rounded-xl border border-zinc-800 bg-zinc-950 p-4 shadow-2xl transition-all data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <Dialog.Title class="text-sm font-semibold text-zinc-200">Jump to a note</Dialog.Title>
            <input
              class="mt-3 w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-sky-600"
              placeholder="Filter by title or summary"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
            <ul class="mt-3 max-h-80 overflow-y-auto">
              <For each={matches()}>
                {(note) => (
                  <li>
                    <Link
                      to="/notes/$slug"
                      params={{ slug: note.slug }}
                      onClick={() => setOpen(false)}
                      class="block rounded-md px-3 py-2 hover:bg-zinc-800"
                    >
                      <span class="block text-sm text-zinc-100">{note.title}</span>
                      <span class="block text-xs text-zinc-500">{note.summary}</span>
                    </Link>
                  </li>
                )}
              </For>
            </ul>
            <div class="mt-3 flex justify-end">
              <Dialog.Close class="rounded-md border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200">Close</Dialog.Close>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
