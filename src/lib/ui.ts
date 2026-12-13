import { createSignal } from 'solid-js'

/** Shared UI state: the search dialog and the mobile navigation drawer. */
export const [searchOpen, setSearchOpen] = createSignal(false)
export const [drawerOpen, setDrawerOpen] = createSignal(false)

/** Chip classes for a note status such as merged, ready, proposal or living. */
export function statusChip(status: string): string {
  const s = status.toLowerCase()
  if (/(merged|accepted|reported|done|living)/.test(s)) return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
  if (/(ready|proposal|research|working)/.test(s)) return 'border-sky-500/40 bg-sky-500/10 text-sky-300'
  if (/(blocked)/.test(s)) return 'border-rose-500/40 bg-rose-500/10 text-rose-300'
  return 'border-zinc-700 bg-zinc-800/50 text-zinc-400'
}

