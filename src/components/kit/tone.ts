/** Colour tones shared by the kit: chips, callouts, stat tiles and timeline nodes. */
export type Tone = 'good' | 'info' | 'warn' | 'risk' | 'violet' | 'neutral'

export const TONES: Record<Tone, { chip: string; dot: string; text: string; border: string; panel: string; bar: string }> = {
  good: {
    chip: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
    border: 'border-emerald-500/30',
    panel: 'border-emerald-900/60 bg-emerald-950/20',
    bar: 'bg-emerald-400',
  },
  info: {
    chip: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
    dot: 'bg-sky-400',
    text: 'text-sky-300',
    border: 'border-sky-500/30',
    panel: 'border-sky-900/60 bg-sky-950/20',
    bar: 'bg-sky-400',
  },
  warn: {
    chip: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    dot: 'bg-amber-400',
    text: 'text-amber-300',
    border: 'border-amber-500/30',
    panel: 'border-amber-900/60 bg-amber-950/20',
    bar: 'bg-amber-400',
  },
  risk: {
    chip: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
    dot: 'bg-rose-400',
    text: 'text-rose-300',
    border: 'border-rose-500/30',
    panel: 'border-rose-900/60 bg-rose-950/20',
    bar: 'bg-rose-400',
  },
  violet: {
    chip: 'border-violet-500/40 bg-violet-500/10 text-violet-300',
    dot: 'bg-violet-400',
    text: 'text-violet-300',
    border: 'border-violet-500/30',
    panel: 'border-violet-900/60 bg-violet-950/20',
    bar: 'bg-violet-400',
  },
  neutral: {
    chip: 'border-zinc-700 bg-zinc-800/60 text-zinc-300',
    dot: 'bg-zinc-500',
    text: 'text-zinc-300',
    border: 'border-zinc-700',
    panel: 'border-zinc-800 bg-zinc-900/40',
    bar: 'bg-zinc-500',
  },
}

const ALIASES: Record<string, Tone> = {
  good: 'good', ok: 'good', done: 'good', merged: 'good', success: 'good', tip: 'good', answered: 'good', accepted: 'good', decided: 'good',
  info: 'info', note: 'info', working: 'info', progress: 'info',
  warn: 'warn', warning: 'warn', attention: 'warn', pending: 'warn',
  risk: 'risk', danger: 'risk', blocked: 'risk', bad: 'risk',
  violet: 'violet', ready: 'violet', proposed: 'violet',
  neutral: 'neutral', later: 'neutral', deferred: 'neutral',
}

export function toneOf(value: string | undefined, fallback: Tone = 'neutral'): Tone {
  return (value && ALIASES[value.toLowerCase()]) || fallback
}
