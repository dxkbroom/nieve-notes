import { For, Show, createSignal } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { TONES, toneOf, type Tone } from './tone.ts'

/**
 * Building blocks for MDX pages. Content goes in as children, so markdown inside a component renders
 * as markdown:
 *
 *   <Callout type="warning" title="Flaky test">
 *     Fails in **2 of 8** runs.
 *   </Callout>
 */

export function Chip(props: { tone?: Tone; dot?: boolean; children: JSX.Element }) {
  const t = () => TONES[props.tone ?? 'neutral']
  return (
    <span class={'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ' + t().chip}>
      <Show when={props.dot}>
        <span class={'h-1.5 w-1.5 rounded-full ' + t().dot} />
      </Show>
      {props.children}
    </span>
  )
}

/* ---------- stat tiles ---------- */

const COLS: Record<number, string> = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-5', 6: 'md:grid-cols-3 xl:grid-cols-6' }

/** A grid of <Stat> tiles. cols is how many fit on a wide screen. */
export function StatTiles(props: { cols?: number; children: JSX.Element }) {
  return <div class={'kb-raw grid grid-cols-2 gap-3 ' + (COLS[props.cols ?? 3] ?? COLS[3])}>{props.children}</div>
}

export function Stat(props: { label: string; value: string | number; hint?: string; tone?: string; href?: string }) {
  const tone = () => TONES[toneOf(props.tone)]
  const body = () => (
    <>
      <span class="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
        <span class={'h-1.5 w-1.5 rounded-full ' + tone().dot} />
        {props.label}
      </span>
      <span class={'mt-2 block text-2xl leading-tight font-semibold tracking-tight ' + (props.tone ? tone().text : 'text-zinc-100')}>{props.value}</span>
      <Show when={props.hint}>
        <span class="mt-2 block text-xs leading-snug text-zinc-500">{props.hint}</span>
      </Show>
    </>
  )
  return (
    <Show when={props.href} fallback={<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">{body()}</div>}>
      <a
        href={props.href}
        target={props.href!.startsWith('http') ? '_blank' : undefined}
        rel="noreferrer"
        class="block rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 no-underline transition-colors hover:border-sky-700 hover:bg-zinc-900"
      >
        {body()}
      </a>
    </Show>
  )
}

/* ---------- callouts ---------- */

const CALLOUT: Record<string, { tone: Tone; label: string; icon: string }> = {
  note: { tone: 'info', label: 'Note', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z' },
  tip: { tone: 'good', label: 'Done', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm-1.2 14.4L6.6 12.2l1.4-1.4 2.8 2.8 5.2-5.2 1.4 1.4-6.6 6.6z' },
  warning: { tone: 'warn', label: 'Needs attention', icon: 'M12 2L1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z' },
  risk: { tone: 'risk', label: 'Risk', icon: 'M12 2L4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z' },
}

export function Callout(props: { type?: 'note' | 'tip' | 'warning' | 'risk'; title?: string; children: JSX.Element }) {
  const c = () => CALLOUT[props.type ?? 'note']
  const t = () => TONES[c().tone]
  return (
    <aside class={'kb-raw my-6 flex gap-3 rounded-xl border px-4 py-3.5 ' + t().panel} role="note">
      <svg viewBox="0 0 24 24" class={'mt-0.5 h-5 w-5 shrink-0 fill-current ' + t().text} aria-hidden="true">
        <path d={c().icon} />
      </svg>
      <div class="min-w-0 flex-1">
        <p class={'m-0 text-sm font-semibold ' + t().text}>{props.title || c().label}</p>
        <div class="kb-prose kb-prose-tight mt-1 text-sm">{props.children}</div>
      </div>
    </aside>
  )
}

/* ---------- collapsible details ---------- */

export function Details(props: { summary: string; open?: boolean; tag?: string; tone?: string; children: JSX.Element }) {
  return (
    <details open={props.open} class="kb-raw group my-6 rounded-xl border border-zinc-800 bg-zinc-900/40 open:bg-zinc-900/60">
      <summary class="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-medium text-zinc-100 marker:content-none hover:text-zinc-100">
        <span class="text-zinc-500 transition-transform group-open:rotate-90">›</span>
        <span class="min-w-0 flex-1">{props.summary}</span>
        <Show when={props.tag}>
          <Chip tone={toneOf(props.tone ?? props.tag)}>{props.tag}</Chip>
        </Show>
      </summary>
      <div class="kb-prose kb-prose-tight border-t border-zinc-800/80 px-4 py-3 text-sm">{props.children}</div>
    </details>
  )
}

/* ---------- tabs ---------- */

/**
 * <Tabs titles={['A', 'B']} active={2}> with one <Tab> per title. All panels are in the page; CSS shows
 * the active one, so code views inside hidden tabs still mount.
 */
export function Tabs(props: { titles: string[]; active?: number; children: JSX.Element }) {
  const [active, setActive] = createSignal(Math.min(Math.max((props.active ?? 1) - 1, 0), props.titles.length - 1))
  const onKey = (e: KeyboardEvent) => {
    const n = props.titles.length
    if (e.key === 'ArrowRight') setActive((active() + 1) % n)
    else if (e.key === 'ArrowLeft') setActive((active() - 1 + n) % n)
    else return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=tab]')[active()]?.focus()
  }
  return (
    <div class="kb-tabs kb-raw my-6 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/30" data-active={active()}>
      <div role="tablist" onKeyDown={onKey} class="kb-scroll flex gap-1 overflow-x-auto border-b border-zinc-800 bg-zinc-900/60 px-2 pt-2">
        <For each={props.titles}>
          {(title, i) => (
            <button
              type="button"
              role="tab"
              aria-selected={active() === i() ? 'true' : 'false'}
              tabindex={active() === i() ? 0 : -1}
              onClick={() => setActive(i())}
              class={
                'shrink-0 rounded-t-lg border-x border-t px-3.5 py-2 text-sm transition-colors ' +
                (active() === i() ? 'border-zinc-700 bg-zinc-950 text-zinc-100' : 'border-transparent text-zinc-400 hover:text-zinc-200')
              }
            >
              {title}
            </button>
          )}
        </For>
      </div>
      <div class="kb-tabpanels p-4">{props.children}</div>
    </div>
  )
}

export function Tab(props: { children: JSX.Element }) {
  return <div class="kb-tab kb-prose kb-prose-tight" role="tabpanel">{props.children}</div>
}

/* ---------- link cards ---------- */

export function LinkGrid(props: { children: JSX.Element }) {
  return <div class="kb-raw my-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{props.children}</div>
}

export function LinkCard(props: { title: string; href: string; kicker?: string; children?: JSX.Element }) {
  const external = () => /^https?:/.test(props.href)
  return (
    <a
      href={props.href}
      target={external() ? '_blank' : undefined}
      rel="noreferrer"
      class="group flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 no-underline transition-colors hover:border-sky-700 hover:bg-zinc-900/80"
    >
      <Show when={props.kicker}>
        <span class="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">{props.kicker}</span>
      </Show>
      <span class="mt-0.5 flex items-center justify-between gap-2 font-medium text-zinc-100 group-hover:text-sky-300">
        {props.title}
        <span class="text-zinc-600 group-hover:text-sky-400">{external() ? '↗' : '→'}</span>
      </span>
      <Show when={props.children}>
        <span class="mt-1 text-sm leading-snug text-zinc-500">{props.children}</span>
      </Show>
    </a>
  )
}

/* ---------- flow strip ---------- */

export function Flow(props: { children: JSX.Element }) {
  return (
    <ol class="kb-flow kb-raw my-6 grid list-none gap-3 space-y-0 p-0" style={{ 'grid-template-columns': 'repeat(auto-fit, minmax(10.5rem, 1fr))' }}>
      {props.children}
    </ol>
  )
}

/** One step in a <Flow>: numbered by its position. */
export function Step(props: { title: string; tone?: string; children?: JSX.Element }) {
  return (
    <li class={'kb-step min-w-0 rounded-xl border p-3 ' + TONES[toneOf(props.tone, 'neutral')].panel}>
      <p class="m-0 flex items-start gap-2 text-sm font-semibold text-zinc-100">
        <span class={'kb-step-n mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] text-zinc-950 ' + TONES[toneOf(props.tone, 'info')].bar} />
        <span>{props.title}</span>
      </p>
      <Show when={props.children}>
        <div class="kb-prose kb-prose-tight mt-1.5 text-xs text-zinc-400">{props.children}</div>
      </Show>
    </li>
  )
}

/* ---------- timeline ---------- */

export function Timeline(props: { children: JSX.Element }) {
  return <ol class="kb-raw relative my-6 ml-2 list-none space-y-0 border-l border-zinc-800 p-0">{props.children}</ol>
}

export function TimelineItem(props: { date: string; title: string; tone?: string; children?: JSX.Element }) {
  return (
    <li class="relative pb-6 pl-6 last:pb-0">
      <span class={'absolute top-1.5 -left-[5px] h-2.5 w-2.5 rounded-full ring-4 ring-zinc-950 ' + TONES[toneOf(props.tone, 'info')].dot} />
      <p class="m-0 text-xs text-zinc-500">{props.date}</p>
      <p class="m-0 mt-0.5 font-medium text-zinc-100">{props.title}</p>
      <Show when={props.children}>
        <div class="kb-prose kb-prose-tight mt-1 text-sm text-zinc-400">{props.children}</div>
      </Show>
    </li>
  )
}
