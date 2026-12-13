import { useRouter } from '@tanstack/solid-router'
import { createEffect } from 'solid-js'
import type { Block } from '~/lib/content'
import { mountCode } from '~/lib/code'
import { Blocks } from './kit/registry'

/** Open the collapsed sections around the element a #hash points to, then scroll to it. */
function revealHash() {
  const id = decodeURIComponent(location.hash.slice(1))
  const target = id ? document.getElementById(id) : null
  if (!target) return
  let changed = false
  const own = target.matches('details') ? target : target.querySelector(':scope > details')
  if (own instanceof HTMLDetailsElement && !own.open) {
    own.open = true
    changed = true
  }
  for (let p = target.parentElement?.closest('details'); p; p = p.parentElement?.closest('details') ?? null) {
    if (!p.open) {
      p.open = true
      changed = true
    }
  }
  if (changed) target.scrollIntoView()
}

/** A note body: markdown chunks and embedded Solid components, with code views mounted over the code blocks. */
export function Markdown(props: { blocks: Block[] }) {
  const router = useRouter()
  let el: HTMLElement | undefined
  createEffect(
    () => props.blocks,
    () => {
      if (!el) return
      let cancelled = false
      let dispose: (() => void) | undefined
      void mountCode(el).then((d) => {
        if (cancelled) d()
        else dispose = d
      })
      revealHash()
      window.addEventListener('hashchange', revealHash)
      return () => {
        cancelled = true
        dispose?.()
        window.removeEventListener('hashchange', revealHash)
      }
    },
  )
  // Links between notes navigate inside the app instead of reloading the page.
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as HTMLElement).closest('a')
    const href = a?.getAttribute('href')
    if (!a || !href || a.target === '_blank' || !href.startsWith('/notes/')) return
    e.preventDefault()
    router.history.push(href)
  }
  return (
    <article ref={(e) => (el = e)} onClick={onClick}>
      <Blocks blocks={props.blocks} />
    </article>
  )
}
