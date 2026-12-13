import { For, Show, createSignal } from 'solid-js'
import { TONES, toneOf, type Tone } from './tone'

/** Rendered markdown from a component body. Links to other notes navigate in-app through the page's click handler. */
export function Html(props: { html: string; class?: string }) {
  return <div class={'kb-prose kb-prose-tight ' + (props.class ?? '')} innerHTML={props.html} />
}

export function Chip(props: { tone?: Tone; dot?: boolean; children: any }) {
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

export type StatItem = { label: string; value: string; hint?: string; tone?: string; href?: string }

function Tile(props: { item: StatItem }) {
  const i = () => props.item
  const tone = () => TONES[toneOf(i().tone)]
  const body = (
    <>
      <span class="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
        <span class={'h-1.5 w-1.5 rounded-full ' + tone().dot} />
        {i().label}
      </span>
      <span class={'mt-2 block text-2xl leading-tight font-semibold tracking-tight ' + (i().tone ? tone().text : 'text-white')}>{i().value}</span>
      <Show when={i().hint}>
        <span class="mt-2 block text-xs leading-snug text-zinc-500">{i().hint}</span>
      </Show>
    </>
  )
  return (
    <Show
      when={i().href}
      fallback={<div class="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">{body}</div>}
    >
      <a
        href={i().href}
        target={i().href!.startsWith('http') ? '_blank' : undefined}
        rel="noreferrer"
        class="block rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 transition-colors hover:border-sky-700 hover:bg-zinc-900"
      >
        {body}
      </a>
    </Show>
  )
}

const COLS: Record<number, string> = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4', 5: 'md:grid-cols-5', 6: 'md:grid-cols-3 xl:grid-cols-6' }

export function Stats(props: { items: StatItem[] }) {
  return (
    <div class={'grid grid-cols-2 gap-3 ' + (COLS[props.items.length] ?? 'md:grid-cols-3')}>
      <For each={props.items}>{(item) => <Tile item={item} />}</For>
    </div>
  )
}

/* ---------- callouts ---------- */

const CALLOUT: Record<string, { tone: Tone; label: string; icon: string }> = {
  note: { tone: 'info', label: 'Note', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z' },
  tip: { tone: 'good', label: 'Done', icon: 'M12 2a10 10 0 100 20 10 10 0 000-20zm-1.2 14.4L6.6 12.2l1.4-1.4 2.8 2.8 5.2-5.2 1.4 1.4-6.6 6.6z' },
  warning: { tone: 'warn', label: 'Needs attention', icon: 'M12 2L1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V9h2v4z' },
  risk: { tone: 'risk', label: 'Risk', icon: 'M12 2L4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3zm1 14h-2v-2h2v2zm0-4h-2V7h2v5z' },
}

export function Callout(props: { type: string; title?: string; html: string }) {
  const c = () => CALLOUT[props.type] ?? CALLOUT.note
  const t = () => TONES[c().tone]
  return (
    <aside class={'flex gap-3 rounded-xl border px-4 py-3.5 ' + t().panel} role="note">
      <svg viewBox="0 0 24 24" class={'mt-0.5 h-5 w-5 shrink-0 fill-current ' + t().text} aria-hidden="true">
        <path d={c().icon} />
      </svg>
      <div class="min-w-0 flex-1">
        <p class={'text-sm font-semibold ' + t().text}>{props.title || c().label}</p>
        <Html html={props.html} class="mt-1 text-sm" />
      </div>
    </aside>
  )
}

/* ---------- collapsible details ---------- */

export function Details(props: { summary: string; html: string; open?: boolean; tag?: string; tone?: string }) {
  return (
    <details open={props.open} class="group rounded-xl border border-zinc-800 bg-zinc-900/40 open:bg-zinc-900/60">
      <summary class="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-medium text-zinc-100 marker:content-none hover:text-white">
        <span class="text-zinc-500 transition-transform group-open:rotate-90">›</span>
        <span class="min-w-0 flex-1">{props.summary}</span>
        <Show when={props.tag}>
          <Chip tone={toneOf(props.tone ?? props.tag)}>{props.tag}</Chip>
        </Show>
      </summary>
      <div class="border-t border-zinc-800/80 px-4 py-3">
        <Html html={props.html} class="text-sm" />
      </div>
    </details>
  )
}

/* ---------- tabs ---------- */

export type TabItem = { title: string; html: string }

export function Tabs(props: { tabs: TabItem[] }) {
  const [active, setActive] = createSignal(0)
  const onKey = (e: KeyboardEvent) => {
    const n = props.tabs.length
    if (e.key === 'ArrowRight') setActive((active() + 1) % n)
    else if (e.key === 'ArrowLeft') setActive((active() - 1 + n) % n)
    else return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=tab]')[active()]?.focus()
  }
  return (
    <div class="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/30">
      <div role="tablist" onKeyDown={onKey} class="kb-scroll flex gap-1 overflow-x-auto border-b border-zinc-800 bg-zinc-900/60 px-2 pt-2">
        <For each={props.tabs}>
          {(tab, i) => (
            <button
              type="button"
              role="tab"
              aria-selected={active() === i() ? 'true' : 'false'}
              tabindex={active() === i() ? 0 : -1}
              onClick={() => setActive(i())}
              class={
                'shrink-0 rounded-t-lg border-x border-t px-3.5 py-2 text-sm transition-colors ' +
                (active() === i()
                  ? 'border-zinc-700 bg-zinc-950 text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200')
              }
            >
              {tab.title}
            </button>
          )}
        </For>
      </div>
      <For each={props.tabs}>
        {(tab, i) => (
          <div role="tabpanel" class={'p-4 ' + (active() === i() ? '' : 'hidden')}>
            <Html html={tab.html} />
          </div>
        )}
      </For>
    </div>
  )
}

/* ---------- link cards ---------- */

export type LinkItem = { title: string; href: string; desc?: string; kicker?: string }

export function LinkGrid(props: { items: LinkItem[] }) {
  return (
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <For each={props.items}>
        {(l) => (
          <a
            href={l.href}
            target={/^https?:/.test(l.href) ? '_blank' : undefined}
            rel="noreferrer"
            class="group flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 transition-colors hover:border-sky-700 hover:bg-zinc-900/80"
          >
            <Show when={l.kicker}>
              <span class="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">{l.kicker}</span>
            </Show>
            <span class="mt-0.5 flex items-center justify-between gap-2 font-medium text-zinc-100 group-hover:text-sky-300">
              {l.title}
              <span class="text-zinc-600 group-hover:text-sky-400">{/^https?:/.test(l.href) ? '↗' : '→'}</span>
            </span>
            <Show when={l.desc}>
              <span class="mt-1 text-sm leading-snug text-zinc-500">{l.desc}</span>
            </Show>
          </a>
        )}
      </For>
    </div>
  )
}

/* ---------- flow strip ---------- */

export type FlowStep = { title: string; html: string; tone?: string }

export function Flow(props: { steps: FlowStep[]; vertical?: boolean }) {
  return (
    <ol class={'flex gap-2 ' + (props.vertical ? 'flex-col' : 'flex-col md:flex-row md:flex-wrap')}>
      <For each={props.steps}>
        {(s, i) => (
          <>
            <li class={'min-w-0 flex-1 rounded-xl border p-3 ' + TONES[toneOf(s.tone, 'neutral')].panel}>
              <p class="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <span class={'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] text-zinc-950 ' + TONES[toneOf(s.tone, 'info')].bar}>
                  {i() + 1}
                </span>
                {s.title}
              </p>
              <Show when={s.html}>
                <Html html={s.html} class="mt-1.5 text-xs text-zinc-400" />
              </Show>
            </li>
            <Show when={i() < props.steps.length - 1}>
              <li aria-hidden="true" class={'flex shrink-0 items-center justify-center text-zinc-600 ' + (props.vertical ? 'rotate-90 py-0' : 'rotate-90 md:rotate-0')}>
                →
              </li>
            </Show>
          </>
        )}
      </For>
    </ol>
  )
}
