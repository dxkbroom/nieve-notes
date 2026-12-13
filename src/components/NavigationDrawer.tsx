import { Link } from '@tanstack/solid-router'
import { Dialog } from '@subf/ui/dialog'
import { For, Show, createEffect, createSignal } from 'solid-js'
import { NavIcon, sectionIcon } from '~/components/NavIcon'
import { SidebarTree } from '~/components/SidebarTree'
import { TABS, countIn, type Tab } from '~/lib/nav'
import { drawerOpen, setDrawerOpen } from '~/lib/ui'

export function NavigationDrawer(props: { tab: Tab; active: () => string; onSection: (tab: Tab) => void }) {
  const [selecting, setSelecting] = createSignal(false)
  createEffect(drawerOpen, (open) => {
    if (!open) setSelecting(false)
  })
  let sectionButton!: HTMLButtonElement

  return (
    <Dialog.Portal>
      <Dialog.Backdrop class="kb-drawer-backdrop lg:hidden" />
      <Dialog.Viewport class="kb-drawer-viewport lg:hidden">
        <Dialog.Popup class="kb-drawer">
          <div class="kb-drawer-header">
            <Dialog.Title class="sr-only">Site navigation</Dialog.Title>
            <Link to="/" class="flex items-center gap-2.5 font-semibold text-zinc-100" onClick={() => setDrawerOpen(false)}>
              <span class="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-400 text-sm font-bold text-zinc-950">N</span>
              Nieve notes
            </Link>
            <Dialog.Close class="kb-drawer-close" aria-label="Close navigation">
              <NavIcon name="close" />
            </Dialog.Close>
          </div>

          <div class="kb-drawer-scroll kb-scroll">
            <div class="kb-section-picker">
              <button
                ref={sectionButton}
                type="button"
                class="kb-section-trigger"
                aria-label={`Choose section · ${props.tab.label} · ${countIn(props.tab)} pages`}
                aria-expanded={selecting() ? 'true' : 'false'}
                aria-controls="kb-drawer-sections"
                onClick={() => setSelecting(!selecting())}
              >
                <NavIcon name={sectionIcon[props.tab.id]} class="kb-section-icon" />
                <span class="flex-1 text-left font-medium">{props.tab.label}</span>
                <span class="kb-nav-count">{countIn(props.tab)}</span>
                <NavIcon name="chevronDown" class="kb-section-chevron" />
              </button>
              <div id="kb-drawer-sections" class="kb-section-options" hidden={!selecting()}>
                <For each={TABS}>{(tab) => (
                  <button
                    type="button"
                    class="kb-section-option"
                    aria-pressed={props.tab.id === tab.id ? 'true' : 'false'}
                    onClick={() => {
                      props.onSection(tab)
                      setSelecting(false)
                      sectionButton.focus()
                    }}
                  >
                    <NavIcon name={sectionIcon[tab.id]} class="kb-section-icon" />
                    <span class="min-w-0 flex-1">
                      <span class="block font-medium">{tab.label}</span>
                      <span class="block text-xs text-zinc-400">{countIn(tab)} pages</span>
                    </span>
                    <Show when={props.tab.id === tab.id}><NavIcon name="check" class="kb-section-icon" /></Show>
                  </button>
                )}</For>
              </div>
            </div>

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
