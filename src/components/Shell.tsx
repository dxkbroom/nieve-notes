import { Link, useRouterState } from '@tanstack/solid-router'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { Appearance } from '~/components/Appearance'
import { SearchDialog } from '~/components/SearchDialog'
import { SidebarTree } from '~/components/SidebarTree'
import { TABS, countIn, slugOfPath, tabById, tabOfPath, type Tab, type TabId } from '~/lib/nav'
import { drawerOpen, readSidebar, setDrawerOpen, setSearchOpen, sidebarCollapsed, toggleSidebar } from '~/lib/ui'

function SidebarIcon(props: { collapsed: boolean }) {
  return (
    <svg viewBox="0 0 20 20" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <rect x="2.5" y="3.5" width="15" height="13" rx="2.5" />
      <path d="M7.5 3.5v13" />
      <Show when={!props.collapsed}>
        <path d="M4.6 7.5h1.2M4.6 10h1.2M4.6 12.5h1.2" stroke-width="1.3" />
      </Show>
    </svg>
  )
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 20 20" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
      <path d="M3 5.5h14M3 10h14M3 14.5h14" />
    </svg>
  )
}

/** Header, section tabs, the section's sidebar (a drawer on narrow screens) and the page area. */
export function Shell(props: { children: JSX.Element }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const tab = createMemo(() => tabOfPath(pathname()))
  const active = () => slugOfPath(pathname())
  const [mac, setMac] = createSignal(false)
  const [drawerTab, setDrawerTab] = createSignal<TabId>('kb')
  const shown = () => tabById(drawerTab()) as Tab

  onSettled(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.platform))
    readSidebar()
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      } else if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleSidebar()
      } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setSearchOpen(true)
      } else if (e.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  createEffect(
    () => pathname(),
    () => {
      setDrawerOpen(false)
    },
  )
  createEffect(
    () => drawerOpen(),
    (open) => {
      if (open) setDrawerTab(tab()?.id ?? 'kb')
    },
  )

  return (
    <div class="root min-h-screen">
      <header class="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
        <div class="mx-auto flex h-14 max-w-[96rem] items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
          <button
            type="button"
            aria-label="Open navigation"
            onClick={() => setDrawerOpen(true)}
            class="-ml-1 rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100 lg:hidden"
          >
            <MenuIcon />
          </button>
          <Show when={tab()}>
            <button
              type="button"
              aria-label={sidebarCollapsed() ? 'Show sidebar' : 'Hide sidebar'}
              aria-pressed={sidebarCollapsed() ? 'true' : 'false'}
              title={(sidebarCollapsed() ? 'Show' : 'Hide') + ' sidebar (' + (mac() ? '⌘' : 'Ctrl') + '+B)'}
              onClick={toggleSidebar}
              class="hidden rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100 lg:block"
            >
              <SidebarIcon collapsed={sidebarCollapsed()} />
            </button>
          </Show>
          <Link to="/" class="flex items-center gap-2.5">
            <span class="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-400 text-sm font-bold text-zinc-950">N</span>
            <span class="font-semibold tracking-tight text-zinc-100">Nieve notes</span>
          </Link>
          <nav class="ml-4 hidden h-full items-stretch gap-1 md:flex" aria-label="Sections">
            <For each={TABS}>
              {(t) => (
                <Link
                  to="/section/$id"
                  params={{ id: t.id }}
                  class={
                    'flex items-center border-b-2 px-3 text-sm transition-colors ' +
                    (tab()?.id === t.id
                      ? 'border-sky-400 text-zinc-100'
                      : 'border-transparent text-zinc-400 hover:text-zinc-100')
                  }
                >
                  {t.label}
                </Link>
              )}
            </For>
          </nav>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            class="ml-auto flex h-9 items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 text-sm text-zinc-500 transition-colors hover:border-zinc-700 hover:text-zinc-300 md:w-64"
          >
            <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <circle cx="9" cy="9" r="6" />
              <path d="M14 14l4 4" />
            </svg>
            <span class="hidden flex-1 text-left md:block">Search</span>
            <kbd class="hidden rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] md:block">{mac() ? '⌘ K' : 'Ctrl K'}</kbd>
          </button>
          <Appearance />
        </div>
      </header>

      <div class="mx-auto flex max-w-[96rem]">
        <Show when={tab()}>
          <aside class="kb-sidebar kb-scroll sticky top-14 hidden h-[calc(100vh-3.5rem)] w-72 shrink-0 overflow-y-auto border-r border-zinc-800/70 lg:block">
            <SidebarTree tab={tab() as Tab} active={active} />
          </aside>
        </Show>
        <main class="min-w-0 flex-1">{props.children}</main>
      </div>

      <Show when={drawerOpen()}>
        <div class="fixed inset-0 z-40 lg:hidden">
          <div class="absolute inset-0 bg-black/60" onClick={() => setDrawerOpen(false)} />
          <div class="absolute inset-y-0 left-0 flex w-80 max-w-[88vw] flex-col border-r border-zinc-800 bg-zinc-950 shadow-2xl">
            <div class="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
              <Link to="/" class="font-semibold text-zinc-100">Nieve notes</Link>
              <button type="button" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} class="rounded-md px-2 py-1 text-zinc-400 hover:bg-zinc-800/60">✕</button>
            </div>
            <div class="flex gap-1.5 border-b border-zinc-800 p-3">
              <For each={TABS}>
                {(t) => (
                  <button
                    type="button"
                    onClick={() => setDrawerTab(t.id)}
                    class={
                      'rounded-full border px-3 py-1 text-xs transition-colors ' +
                      (drawerTab() === t.id
                        ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                        : 'border-zinc-800 text-zinc-400 hover:text-zinc-100')
                    }
                  >
                    {t.label} <span class="text-zinc-500">{countIn(t)}</span>
                  </button>
                )}
              </For>
            </div>
            <div class="kb-scroll flex-1 overflow-y-auto">
              <SidebarTree tab={shown()} active={active} />
            </div>
          </div>
        </div>
      </Show>

      <SearchDialog />
    </div>
  )
}

