import { Link, useRouterState } from '@tanstack/solid-router'
import { For, Show, createEffect, createMemo, createSignal, onSettled } from 'solid-js'
import { Dialog } from '@subf/ui/dialog'
import type { JSX } from '@solidjs/web'
import { Appearance } from '~/components/Appearance.tsx'
import { NavIcon } from '~/components/NavIcon.tsx'
import { NavigationDrawer } from '~/components/NavigationDrawer.tsx'
import { SearchDialog } from '~/components/SearchDialog.tsx'
import { SidebarTree } from '~/components/SidebarTree.tsx'
import { TABS, slugOfPath, tabOfPath, type Tab } from '~/lib/nav.ts'
import { drawerOpen, readSidebar, setDrawerOpen, setSearchOpen, sidebarCollapsed, toggleSidebar } from '~/lib/ui.ts'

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

/** Header, section tabs, the section's sidebar (a drawer on narrow screens) and the page area. */
export function Shell(props: { children: JSX.Element }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const tab = createMemo(() => tabOfPath(pathname()))
  const active = () => slugOfPath(pathname())
  const [mac, setMac] = createSignal(false)
  const [drawerTab, setDrawerTab] = createSignal<Tab>(TABS[0])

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
      }
    }
    const desktop = matchMedia('(min-width: 64rem)')
    const closeOnDesktop = () => {
      if (desktop.matches) setDrawerOpen(false)
    }
    desktop.addEventListener('change', closeOnDesktop)
    window.addEventListener('keydown', onKey)
    return () => {
      desktop.removeEventListener('change', closeOnDesktop)
      window.removeEventListener('keydown', onKey)
    }
  })

  createEffect(
    () => pathname(),
    () => {
      setDrawerOpen(false)
    },
  )
  return (
    <Dialog.Root open={drawerOpen()} onOpenChange={(open) => {
      if (open) setDrawerTab(tab() ?? TABS[0])
      setDrawerOpen(open)
    }}>
      <div class="root min-h-screen">
        <header class="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
          <div class="mx-auto flex h-14 max-w-[96rem] items-center gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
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
            <Link to="/" aria-label="Nieve notes home" class="flex min-w-0 items-center gap-2.5">
              <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-400 text-sm font-bold text-zinc-950">N</span>
              <span class="hidden truncate font-semibold tracking-tight text-zinc-100 lg:block">Nieve notes</span>
            </Link>
            <nav class="ml-4 hidden h-full items-stretch gap-1 lg:flex" aria-label="Sections">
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
              aria-label="Search notes"
              onClick={() => setSearchOpen(true)}
              class="ml-auto flex size-10 shrink-0 items-center justify-center gap-2 rounded-lg text-zinc-300 transition-colors hover:bg-zinc-800 lg:h-9 lg:w-64 lg:justify-start lg:border lg:border-zinc-800 lg:bg-zinc-900/70 lg:px-3 lg:text-sm lg:text-zinc-500 lg:hover:border-zinc-700 lg:hover:text-zinc-300"
            >
              <svg viewBox="0 0 20 20" class="size-[18px] shrink-0 lg:size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="9" cy="9" r="6" />
                <path d="M14 14l4 4" />
              </svg>
              <span class="hidden flex-1 text-left lg:block">Search</span>
              <kbd class="hidden rounded border border-zinc-700 px-1.5 py-0.5 text-[10px] lg:block">{mac() ? '⌘ K' : 'Ctrl K'}</kbd>
            </button>
            <div class="hidden lg:block"><Appearance /></div>
            <Dialog.Trigger class="kb-drawer-trigger lg:hidden" aria-label="Open navigation">
              <NavIcon name="sidebar" />
            </Dialog.Trigger>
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

        <NavigationDrawer tab={drawerTab()} active={active} onSection={setDrawerTab} />
        <SearchDialog />
      </div>
    </Dialog.Root>
  )
}

