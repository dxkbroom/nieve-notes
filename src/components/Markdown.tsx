import { useRouter } from '@tanstack/solid-router'
import { createEffect } from 'solid-js'
import { mountCode } from '~/lib/code'

export function Markdown(props: { html: string }) {
  const router = useRouter()
  let el: HTMLElement | undefined
  createEffect(
    () => props.html,
    () => {
      if (!el) return
      let cancelled = false
      let dispose: (() => void) | undefined
      void mountCode(el).then((d) => {
        if (cancelled) d()
        else dispose = d
      })
      return () => {
        cancelled = true
        dispose?.()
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
  return <article ref={(e) => (el = e)} class="kb-prose" innerHTML={props.html} onClick={onClick} />
}

