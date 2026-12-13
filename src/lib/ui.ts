import { createSignal } from 'solid-js'

/** Shared UI state: the search dialog and the mobile navigation drawer. */
export const [searchOpen, setSearchOpen] = createSignal(false)
export const [drawerOpen, setDrawerOpen] = createSignal(false)

const SIDEBAR_KEY = 'nieve-notes:sidebar'

/** Whether the desktop sidebar is collapsed. The page also carries it as html[data-sidebar] (set early by an inline script, so there is no flash). */
export const [sidebarCollapsed, setSidebarCollapsed] = createSignal(false)

export function readSidebar() {
  setSidebarCollapsed(document.documentElement.dataset.sidebar === 'collapsed')
}

export function toggleSidebar() {
  const next = !sidebarCollapsed()
  setSidebarCollapsed(next)
  if (next) document.documentElement.dataset.sidebar = 'collapsed'
  else delete document.documentElement.dataset.sidebar
  try {
    localStorage.setItem(SIDEBAR_KEY, next ? 'collapsed' : 'open')
  } catch {
    // Private mode: the toggle still works for this visit.
  }
}

/** Runs before first paint so a collapsed sidebar never flashes open. */
export const SIDEBAR_INIT = `try{if(localStorage.getItem('${SIDEBAR_KEY}')==='collapsed')document.documentElement.dataset.sidebar='collapsed'}catch(e){}`

/** Chip classes for a note status such as merged, ready, proposal or living. */
export function statusChip(status: string): string {
  const s = status.toLowerCase()
  if (/(merged|accepted|reported|done|living)/.test(s)) return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
  if (/(ready|proposal|research|working)/.test(s)) return 'border-sky-500/40 bg-sky-500/10 text-sky-300'
  if (/(blocked)/.test(s)) return 'border-rose-500/40 bg-rose-500/10 text-rose-300'
  return 'border-zinc-700 bg-zinc-800/50 text-zinc-400'
}

