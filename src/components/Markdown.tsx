import { createEffect } from 'solid-js'
import { mountCode } from '~/lib/code'

export function Markdown(props: { html: string }) {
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
  return <article ref={(e) => (el = e)} class="kb-prose" innerHTML={props.html} />
}
