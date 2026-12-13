import { Link } from '@tanstack/solid-router'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import { ancestorIds, pinnedOf, treeOf, type FolderNode, type Tab, type TreeNode } from '~/lib/nav'
import { NavIcon } from '~/components/NavIcon'
import { notes } from '~/lib/content'

const STORE = 'nieve-notes:nav-open'

/** Folders the reader opened or closed by hand, remembered across visits. */
const [manual, setManual] = createSignal<Record<string, boolean>>({})

function persist(next: Record<string, boolean>) {
  setManual(next)
  try {
    localStorage.setItem(STORE, JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
}

function PageLink(props: { slug: string; label: string; title: string; active: boolean }) {
  return (
    <Link
      to="/notes/$slug"
      params={{ slug: props.slug }}
      title={props.title}
      data-active={props.active ? 'true' : 'false'}
      aria-current={props.active ? 'page' : undefined}
      class={
        'kb-sidebar-row flex items-center gap-2 rounded-md border-l-2 py-1 pr-2 pl-2 text-[13px] leading-5 transition-colors ' +
        (props.active
          ? 'border-sky-400 bg-sky-500/10 font-medium text-sky-200'
          : 'border-transparent text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100')
      }
    >
      <NavIcon name="file" />
      <span class="min-w-0 truncate">{props.label}</span>
    </Link>
  )
}

function Folder(props: { node: FolderNode; active: () => string; ancestors: () => string[] }) {
  const holdsActive = () => props.ancestors().includes(props.node.id)
  const isOpen = () => manual()[props.node.id] ?? holdsActive()
  const toggle = () => persist({ ...manual(), [props.node.id]: !isOpen() })
  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen() ? 'true' : 'false'}
        class={
          'kb-sidebar-row flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium transition-colors hover:bg-zinc-800/60 ' +
          (holdsActive() ? 'text-zinc-100' : 'text-zinc-300')
        }
      >
        <NavIcon name="folder" />
        <span class="flex-1 truncate">{props.node.label}</span>
        <span class="kb-nav-count">{props.node.count}</span>
        <NavIcon name="chevronRight" class={isOpen() ? 'kb-folder-chevron is-open' : 'kb-folder-chevron'} />
      </button>
      <Show when={isOpen()}>
        <div class="mt-0.5 mb-1 ml-3 border-l border-zinc-800 pl-1.5">
          <For each={props.node.children}>
            {(child) => <TreeItem node={child} active={props.active} ancestors={props.ancestors} />}
          </For>
        </div>
      </Show>
    </div>
  )
}

function TreeItem(props: { node: TreeNode; active: () => string; ancestors: () => string[] }) {
  return (
    <Show
      when={props.node.type === 'folder'}
      fallback={
        <PageLink
          slug={(props.node as Extract<TreeNode, { type: 'page' }>).note.slug}
          label={(props.node as Extract<TreeNode, { type: 'page' }>).note.label}
          title={(props.node as Extract<TreeNode, { type: 'page' }>).note.title}
          active={props.active() === (props.node as Extract<TreeNode, { type: 'page' }>).note.slug}
        />
      }
    >
      <Folder node={props.node as FolderNode} active={props.active} ancestors={props.ancestors} />
    </Show>
  )
}

/** The page tree of one section: pinned pages, then collapsible folders. */
export function SidebarTree(props: { tab: Tab; active: () => string }) {
  const note = createMemo(() => notes.find((n) => n.slug === props.active()))
  const ancestors = createMemo(() => {
    const n = note()
    return n ? ancestorIds(n) : []
  })
  let root: HTMLDivElement | undefined

  onSettled(() => {
    try {
      setManual(JSON.parse(localStorage.getItem(STORE) ?? '{}'))
    } catch {
      /* ignore */
    }
    reveal(ancestors())
  })

  // Opening a page opens its folders, even if the reader closed them earlier.
  function reveal(ids: string[]) {
    if (ids.length === 0) return
    const cur = manual()
    if (!ids.some((id) => cur[id] === false)) return
    const next = { ...cur }
    for (const id of ids) delete next[id]
    persist(next)
  }
  createEffect(
    () => ancestors(),
    (ids) => {
      reveal(ids)
      const frame = requestAnimationFrame(() => {
        const selected = root?.querySelector('[data-active="true"]')
        const scroller = root?.closest<HTMLElement>('.kb-scroll')
        if (!selected || !scroller?.clientHeight) return
        const item = selected.getBoundingClientRect()
        const view = scroller.getBoundingClientRect()
        if (item.top < view.top || item.bottom > view.bottom) scroller.scrollTop += item.top - view.top - 16
      })
      return () => cancelAnimationFrame(frame)
    },
  )

  return (
    <div ref={(e) => (root = e)} class="flex flex-col gap-1 px-3 py-4">
      <Link
        to="/section/$id"
        params={{ id: props.tab.id }}
        class="group mb-1 flex items-center justify-between rounded-md px-2 py-1.5 text-xs font-semibold tracking-wider text-zinc-500 uppercase hover:text-zinc-200"
      >
        {props.tab.label}
        <span class="text-[10px] font-normal tracking-normal text-zinc-600 normal-case group-hover:text-sky-400">Overview →</span>
      </Link>
      <Show when={pinnedOf(props.tab).length > 0}>
        <div class="mb-2 flex flex-col gap-0.5">
          <For each={pinnedOf(props.tab)}>
            {(n) => <PageLink slug={n.slug} label={n.label} title={n.title} active={props.active() === n.slug} />}
          </For>
        </div>
      </Show>
      <For each={treeOf(props.tab)}>
        {(node) => <TreeItem node={node} active={props.active} ancestors={ancestors} />}
      </For>
    </div>
  )
}


