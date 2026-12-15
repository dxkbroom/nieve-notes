import { Link } from '@tanstack/solid-router'
import { Dialog } from '@subf/ui/dialog'
import { Popover } from '@subf/ui/popover'
import { For, Show, createEffect, createSignal } from 'solid-js'
import { Appearance } from '~/components/Appearance.tsx'
import { NavIcon, sectionIcon } from '~/components/NavIcon.tsx'
import { SidebarTree } from '~/components/SidebarTree.tsx'
import { TABS, countIn, type Tab } from '~/lib/nav.ts'
import { drawerOpen, setDrawerOpen } from '~/lib/ui.ts'

export function NavigationDrawer(props: { tab: Tab; active: () => string; onSection: (tab: Tab) => void }) {
  const [selecting, setSelecting] = createSignal(false)
  createEffect(drawerOpen, (open) => {
    if (!open) setSelecting(false)
  })

  return (
    <Dialog.Portal>
      <Dialog.Backdrop class="kb-drawer-backdrop lg:hidden" />
      <Dialog.Viewport class="kb-drawer-viewport lg:hidden">
        <Dialog.Popup class="kb-drawer">
          <div class="kb-drawer-header">
            <Dialog.Title class="sr-only">Site navigation</Dialog.Title>
            <Link to="/" aria-label="Nieve notes home" class="flex min-w-0 items-center gap-2 font-semibold text-zinc-100" onClick={() => setDrawerOpen(false)}>
              <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-400 text-sm font-bold text-zinc-950">N</span>
              <span class="truncate">Nieve notes</span>
            </Link>
            <div class="flex shrink-0 items-center gap-1.5">
              <Appearance id="kb-drawer-appearance" />
              <Dialog.Close class="kb-drawer-close" aria-label="Close navigation">
                <NavIcon name="close" />
              </Dialog.Close>
            </div>
          </div>

          <div class="kb-section-picker">
            <Popover.Root open={selecting()} onOpenChange={setSelecting}>
              <Popover.Trigger
                class="kb-section-trigger"
                aria-label={`Choose section · ${props.tab.label} · ${countIn(props.tab)} pages`}
              >
                <NavIcon name={sectionIcon[props.tab.id]} class="kb-section-icon" />
                <span class="flex-1 text-left font-medium">{props.tab.label}</span>
                <span class="kb-nav-count">{countIn(props.tab)}</span>
                <NavIcon name="chevronDown" class="kb-section-chevron" />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner class="kb-section-positioner" sideOffset={6}>
                  <Popover.Popup class="kb-section-options kb-scroll" aria-label="Choose section">
                    <For each={TABS}>{(tab) => (
                      <Popover.Close
                        class="kb-section-option"
                        aria-pressed={props.tab.id === tab.id ? 'true' : 'false'}
                        onClick={() => props.onSection(tab)}
                      >
                        <NavIcon name={sectionIcon[tab.id]} class="kb-section-icon" />
                        <span class="min-w-0 flex-1">
                          <span class="block font-medium">{tab.label}</span>
                          <span class="block text-xs text-zinc-400">{countIn(tab)} pages</span>
                        </span>
                        <Show when={props.tab.id === tab.id}><NavIcon name="check" class="kb-section-icon" /></Show>
                      </Popover.Close>
                    )}</For>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </div>

          <div class="kb-drawer-scroll kb-scroll">
            <nav aria-label={props.tab.label} onClick={(event) => {
              if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
                  (event.target as Element).closest('a')) setDrawerOpen(false)
            }}>
              <SidebarTree tab={props.tab} active={props.active} />
            </nav>
          </div>
        </Dialog.Popup>
      </Dialog.Viewport>
    </Dialog.Portal>
  )
}
