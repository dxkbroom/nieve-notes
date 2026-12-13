import { useRouter } from '@tanstack/solid-router'
import { Show, createEffect } from 'solid-js'
import type { Note } from '~/lib/content'
import { mountCode } from '~/lib/code'
import { mdxComponents } from './mdx-components'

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

function MdxBody(props: { note: Note }) {
  const Page = props.note.Component!
  return <Page components={mdxComponents(props.note)} />
}

/** A note body: rendered markdown (.md) or a compiled MDX component, with code views mounted over the code blocks. */
export function Markdown(props: { note: Note }) {
  const router = useRouter()
  let el: HTMLElement | undefined
  createEffect(
    () => props.note.slug,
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
    <article ref={(e) => (el = e)} class="kb-prose" onClick={onClick}>
      <Show when={props.note.kind === 'mdx'} fallback={<div innerHTML={props.note.html} />}>
        <MdxBody note={props.note} />
      </Show>
    </article>
  )
}
