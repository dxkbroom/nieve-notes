import { useRouter } from '@tanstack/solid-router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { Dialog } from '@subf/ui/dialog'
import { TABS, countIn, search } from '~/lib/nav.ts'
import { noteBySlug } from '~/lib/content.ts'
import { searchOpen, setSearchOpen } from '~/lib/ui.ts'

type Item = { key: string; title: string; where: string; line?: string; go: () => void }

/** Cmd/Ctrl-K search over titles, summaries, headings and body text. */
export function SearchDialog() {
  const router = useRouter()
  const [query, setQuery] = createSignal('')
  const [sel, setSel] = createSignal(0)

  const go = (href: string) => {
    setSearchOpen(false)
    router.history.push(href)
  }

  const items = createMemo<Item[]>(() => {
    const q = query().trim()
    if (!q) {
      const out: Item[] = []
      const tldr = noteBySlug('tldr')
      if (tldr) out.push({ key: 'tldr', title: tldr.title, where: 'Latest', line: tldr.summary, go: () => go('/notes/tldr') })
      const status = noteBySlug('status')
      if (status) out.push({ key: 'status', title: status.title, where: 'Start here', line: status.summary, go: () => go('/notes/status') })
      for (const t of TABS) {
        out.push({ key: 'tab-' + t.id, title: t.label, where: 'Section · ' + countIn(t) + ' pages', line: t.blurb, go: () => go('/section/' + t.id) })
      }
      return out
    }
    return search(q).map((hit) => ({
      key: hit.entry.note.slug + (hit.heading?.id ?? ''),
      title: hit.entry.title,
      where: hit.entry.where,
      line: hit.heading ? '# ' + hit.heading.text : hit.entry.summary,
      go: () => go('/notes/' + hit.entry.note.slug + (hit.heading ? '#' + hit.heading.id : '')),
    }))
  })

  const onKey = (e: KeyboardEvent) => {
    const n = items().length
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((sel() + 1) % Math.max(n, 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((sel() - 1 + Math.max(n, 1)) % Math.max(n, 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      items()[sel()]?.go()
    }
  }

  return (
    <Dialog.Root
      open={searchOpen()}
      onOpenChange={(value) => {
        setSearchOpen(value)
        if (value) {
          setQuery('')
          setSel(0)
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop class="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] transition-opacity data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Viewport class="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
          <Dialog.Popup class="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl transition-all data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
            <Dialog.Title class="sr-only">Search the notes</Dialog.Title>
            <div class="flex items-center gap-3 border-b border-zinc-800 px-4">
              <svg viewBox="0 0 20 20" class="h-4 w-4 shrink-0 text-zinc-500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="9" cy="9" r="6" />
                <path d="M14 14l4 4" />
              </svg>
              <input
                autofocus
                class="h-12 w-full bg-transparent text-sm text-zinc-100 outline-none placeholder:text-zinc-500"
                placeholder="Search titles, headings and text…"
                value={query()}
                onInput={(e) => {
                  setQuery(e.currentTarget.value)
                  setSel(0)
                }}
                onKeyDown={onKey}
              />
              <kbd class="rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] text-zinc-500">esc</kbd>
            </div>
            <ul class="max-h-[55vh] overflow-y-auto p-2">
              <Show when={query().trim() === ''}>
                <li class="px-3 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">Jump to</li>
              </Show>
              <For each={items()} fallback={<li class="px-3 py-6 text-center text-sm text-zinc-500">No matches</li>}>
                {(item, i) => (
                  <li>
                    <button
                      type="button"
                      onClick={item.go}
                      onMouseMove={() => setSel(i())}
                      class={'block w-full rounded-lg px-3 py-2 text-left ' + (sel() === i() ? 'bg-zinc-800/80' : '')}
                    >
                      <span class="block truncate text-sm text-zinc-100">{item.title}</span>
                      <span class="mt-0.5 block truncate text-[11px] text-sky-400/80">{item.where}</span>
                      <Show when={item.line}>
                        <span class="mt-0.5 block truncate text-xs text-zinc-500">{item.line}</span>
                      </Show>
                    </button>
                  </li>
                )}
              </For>
            </ul>
            <div class="flex items-center justify-between border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
              <span>↑ ↓ to move · Enter to open</span>
              <span>{noteCount()} pages</span>
            </div>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function noteCount(): number {
  return TABS.reduce((n, t) => n + countIn(t), 0)
}


