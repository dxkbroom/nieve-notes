import { For, createEffect, createSignal } from 'solid-js'
import type { Heading } from '~/lib/content'

/** "On this page": the h2 and h3 headings of a note, with the one in view highlighted. */
export function Toc(props: { headings: Heading[]; slug: string; onPick?: () => void }) {
  const [active, setActive] = createSignal('')

  createEffect(
    () => props.slug,
    () => {
      const ids = props.headings.map((h) => h.id)
      let raf = 0
      const update = () => {
        raf = 0
        let cur = ids[0] ?? ''
        for (const id of ids) {
          const el = document.getElementById(id)
          if (!el) continue
          if (el.getBoundingClientRect().top <= 120) cur = id
          else break
        }
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = ids[ids.length - 1] ?? cur
        setActive(cur)
      }
      const onScroll = () => {
        if (!raf) raf = requestAnimationFrame(update)
      }
      window.addEventListener('scroll', onScroll, { passive: true })
      raf = requestAnimationFrame(update)
      return () => {
        window.removeEventListener('scroll', onScroll)
        if (raf) cancelAnimationFrame(raf)
      }
    },
  )

  return (
    <ul class="flex flex-col border-l border-zinc-800 text-[13px] leading-5">
      <For each={props.headings}>
        {(h) => (
          <li>
            <a
              href={'#' + h.id}
              onClick={() => {
                setActive(h.id)
                props.onPick?.()
              }}
              class={
                '-ml-px block border-l py-1 pr-2 transition-colors ' +
                (h.depth === 3 ? 'pl-6 ' : 'pl-3 ') +
                (active() === h.id
                  ? 'border-sky-400 font-medium text-sky-300'
                  : 'border-transparent text-zinc-500 hover:border-zinc-600 hover:text-zinc-200')
              }
            >
              {h.text}
            </a>
          </li>
        )}
      </For>
    </ul>
  )
}

