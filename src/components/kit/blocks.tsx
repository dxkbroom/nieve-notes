import { Show, createEffect, createSignal, onSettled } from 'solid-js'
import type { JSX } from '@solidjs/web'
import { slugify } from '~/lib/slug.ts'
import { Chip } from './basics.tsx'
import { SearchBox } from './data.tsx'
import { TONES, toneOf } from './tone.ts'

/**
 * Collections of cards written as children: <Decisions>, <Entries>, <Questions>, <Cards>, plus a
 * <SortableTable> that makes a plain markdown table sortable and filterable.
 */

/** A search box (and optional expand/collapse) over the [data-kb-item] elements inside it. */
function Filterable(props: { class: string; placeholder: string; expandable?: boolean; noun: string; children: JSX.Element }) {
  let box: HTMLDivElement | undefined
  const [q, setQ] = createSignal('')
  const [count, setCount] = createSignal<[number, number]>([0, 0])
  createEffect(
    () => q().trim().toLowerCase(),
    (query) => {
      const items = box?.querySelectorAll<HTMLElement>('[data-kb-item]') ?? []
      let shown = 0
      items.forEach((el) => {
        const hit = !query || (el.textContent ?? '').toLowerCase().includes(query)
        el.hidden = !hit
        if (hit) shown++
      })
      setCount([shown, items.length])
    },
  )
  const setAll = (open: boolean) => box?.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => (d.open = open))
  return (
    <div class="kb-raw my-6">
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q()} onInput={setQ} placeholder={props.placeholder} />
        <Show when={q().trim()}>
          <span class="text-xs text-zinc-500">
            {count()[0]} of {count()[1]} {props.noun}
          </span>
        </Show>
        <Show when={props.expandable}>
          <span class="ml-auto flex gap-1 text-xs">
            <button type="button" onClick={() => setAll(true)} class="rounded-md border border-zinc-800 px-2 py-1 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200">
              Expand all
            </button>
            <button type="button" onClick={() => setAll(false)} class="rounded-md border border-zinc-800 px-2 py-1 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200">
              Collapse all
            </button>
          </span>
        </Show>
      </div>
      <div ref={box} class={props.class}>
        {props.children}
      </div>
    </div>
  )
}

/* ---------- decisions ---------- */

export function Decisions(props: { filter?: boolean; children: JSX.Element }) {
  return (
    <Show when={props.filter !== false} fallback={<div class="kb-raw my-6 grid gap-3">{props.children}</div>}>
      <Filterable class="grid grid-cols-[minmax(0,1fr)] gap-3" placeholder="Filter decisions…" noun="decisions">
        {props.children}
      </Filterable>
    </Show>
  )
}

/** One decision: id and date up top, the question as the title, the choice (and a Why) as the body. */
export function Decision(props: { id?: string; date?: string; question?: string; tag?: string; children: JSX.Element }) {
  return (
    <article id={props.id ? slugify(props.id) : undefined} data-kb-item class="scroll-mt-20 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
      <div class="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
        <Show when={props.id}>
          <span class="rounded-md bg-sky-500/10 px-1.5 py-0.5 font-mono font-medium text-sky-300">{props.id}</span>
        </Show>
        <Show when={props.date}>
          <span>{props.date}</span>
        </Show>
        <Show when={props.tag}>
          <span class="ml-auto">
            <Chip tone={toneOf(props.tag)}>{props.tag}</Chip>
          </span>
        </Show>
      </div>
      <Show when={props.question}>
        <h3 class="mt-1.5 mb-0 border-0 p-0 text-base font-semibold text-zinc-100">{props.question}</h3>
      </Show>
      <div class="kb-prose kb-prose-tight mt-1.5 text-sm">{props.children}</div>
    </article>
  )
}

export function Why(props: { children: JSX.Element }) {
  return (
    <div class="mt-3 rounded-lg border-l-2 border-sky-700 bg-zinc-950/60 px-3 py-2 text-sm">
      <p class="mb-1 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">Why</p>
      <div class="kb-prose kb-prose-tight">{props.children}</div>
    </div>
  )
}

/* ---------- dated log entries ---------- */

export function Entries(props: { children: JSX.Element }) {
  return (
    <Filterable class="relative ml-2 border-l border-zinc-800" placeholder="Filter the log…" noun="entries" expandable>
      {props.children}
    </Filterable>
  )
}

export function Entry(props: { date: string; title: string; open?: boolean; children: JSX.Element }) {
  return (
    <details id={slugify(props.date + ': ' + props.title)} data-kb-item open={props.open} class="group relative scroll-mt-20 pb-5 pl-6 last:pb-0">
      <span class="absolute top-2 -left-[5px] h-2.5 w-2.5 rounded-full bg-sky-400 ring-4 ring-zinc-950" />
      <summary class="flex cursor-pointer list-none items-baseline gap-3 marker:content-none">
        <span class="shrink-0 font-mono text-xs text-zinc-500">{props.date}</span>
        <span class="min-w-0 flex-1 font-medium text-zinc-100 group-hover:text-zinc-100">{props.title}</span>
        <span class="text-zinc-600 transition-transform group-open:rotate-90">›</span>
      </summary>
      <div class="kb-prose kb-prose-tight mt-2 space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/40 px-4 py-3 text-sm">{props.children}</div>
    </details>
  )
}

/** A labelled line inside an entry: Asked, Done, Read, Result. */
export function Fact(props: { label: string; children: JSX.Element }) {
  const tone = () => TONES[toneOf(props.label === 'Asked' ? 'info' : props.label === 'Done' ? 'good' : props.label === 'Result' ? 'violet' : 'neutral')]
  return (
    <div class="grid gap-x-3 gap-y-1 sm:grid-cols-[4.5rem_1fr]">
      <span class={'h-fit w-fit rounded-md border px-1.5 py-0.5 text-[11px] font-medium tracking-wide uppercase ' + tone().chip}>{props.label}</span>
      <div class="kb-prose kb-prose-tight min-w-0">{props.children}</div>
    </div>
  )
}

/* ---------- open questions ---------- */

export function Questions(props: { children: JSX.Element }) {
  return (
    <Filterable class="grid grid-cols-[minmax(0,1fr)] gap-2" placeholder="Filter questions…" noun="questions" expandable>
      {props.children}
    </Filterable>
  )
}

export function Question(props: { title: string; tag?: string; answer?: string; open?: boolean; children: JSX.Element }) {
  return (
    <details id={slugify(props.title)} data-kb-item open={props.open} class="group scroll-mt-20 rounded-xl border border-zinc-800 bg-zinc-900/40 open:bg-zinc-900/60">
      <summary class="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 marker:content-none">
        <span class="text-zinc-500 transition-transform group-open:rotate-90">›</span>
        <span class="min-w-0 flex-1 basis-60 font-medium text-zinc-100">{props.title}</span>
        <Show when={props.answer}>
          <span class="text-sm text-zinc-400">{props.answer}</span>
        </Show>
        <Show when={props.tag}>
          <Chip tone={toneOf(props.tag, 'warn')}>{props.tag}</Chip>
        </Show>
      </summary>
      <div class="kb-prose kb-prose-tight border-t border-zinc-800/80 px-4 py-3 text-sm">{props.children}</div>
    </details>
  )
}

/* ---------- plain cards ---------- */

export function Cards(props: { filter?: boolean; children: JSX.Element }) {
  return (
    <Show when={props.filter} fallback={<div class="kb-raw my-6 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">{props.children}</div>}>
      <Filterable class="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2" placeholder="Filter…" noun="cards">
        {props.children}
      </Filterable>
    </Show>
  )
}

export function Card(props: { title: string; tag?: string; tone?: string; children: JSX.Element }) {
  return (
    <article data-kb-item class="min-w-0 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
      <div class="flex items-start justify-between gap-2">
        <h3 class="m-0 border-0 p-0 text-base font-semibold text-zinc-100">{props.title}</h3>
        <Show when={props.tag}>
          <Chip tone={toneOf(props.tone ?? props.tag)}>{props.tag}</Chip>
        </Show>
      </div>
      <div class="kb-prose kb-prose-tight mt-1.5 text-sm">{props.children}</div>
    </article>
  )
}

/* ---------- sortable table ---------- */

const cellText = (tr: HTMLTableRowElement, i: number) => (tr.cells[i]?.textContent ?? '').trim()

/** Wraps a markdown table: click a header to sort, type to filter the rows. */
export function SortableTable(props: { filter?: boolean; placeholder?: string; children: JSX.Element }) {
  let root: HTMLDivElement | undefined
  const [q, setQ] = createSignal('')
  const [count, setCount] = createSignal<[number, number]>([0, 0])
  const rows = () => Array.from(root?.querySelectorAll<HTMLTableRowElement>('tbody tr') ?? [])
  createEffect(
    () => q().trim().toLowerCase(),
    (query) => {
      let shown = 0
      for (const tr of rows()) {
        const hit = !query || (tr.textContent ?? '').toLowerCase().includes(query)
        tr.hidden = !hit
        if (hit) shown++
      }
      setCount([shown, rows().length])
    },
  )
  onSettled(() => {
    const heads = Array.from(root?.querySelectorAll<HTMLTableCellElement>('thead th') ?? [])
    heads.forEach((th, i) => {
      th.setAttribute('role', 'columnheader')
      th.tabIndex = 0
      const sort = () => {
        const dir = th.dataset.sort === 'asc' ? 'desc' : 'asc'
        heads.forEach((h) => delete h.dataset.sort)
        th.dataset.sort = dir
        const body = root?.querySelector('tbody')
        const sorted = rows().sort((a, b) =>
          cellText(a, i).localeCompare(cellText(b, i), undefined, { numeric: true, sensitivity: 'base' }) * (dir === 'asc' ? 1 : -1),
        )
        sorted.forEach((tr) => body?.appendChild(tr))
      }
      th.addEventListener('click', sort)
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          sort()
        }
      })
    })
  })
  return (
    <div class="kb-sortable my-6" ref={root}>
      <Show when={props.filter}>
        <div class="mb-3 flex items-center gap-2">
          <SearchBox value={q()} onInput={setQ} placeholder={props.placeholder ?? 'Filter rows…'} />
          <Show when={q().trim()}>
            <span class="text-xs text-zinc-500">
              {count()[0]} of {count()[1]} rows
            </span>
          </Show>
        </div>
      </Show>
      {props.children}
    </div>
  )
}

