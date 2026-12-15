import { For, Show, createEffect, createSignal } from 'solid-js'
import type { Heading } from '~/lib/content.ts'

export function createReadingPosition(
  slug: () => string,
  headings: () => Heading[],
  article: () => HTMLElement | undefined,
) {
  const [position, setPosition] = createSignal({ active: '', progress: 0 })

  createEffect(slug, () => {
    const body = article()
    if (!body) return
    const targets = headings().flatMap(({ id }) => {
      const heading = document.getElementById(id)
      return heading ? [heading] : []
    })
    let frame = 0
    const update = () => {
      frame = 0
      const offset = targets.length ? parseFloat(getComputedStyle(targets[0]).scrollMarginTop) : 0
      const bounds = body.getBoundingClientRect()
      const distance = offset - bounds.top
      const length = Math.max(1, bounds.height + offset - window.innerHeight)
      const progress = Math.floor(100 * Math.min(1, Math.max(0, distance / length)))
      let active = ''
      for (const heading of targets) {
        if (!heading.getClientRects().length) continue
        // The last heading may be visible before it can reach the top of the viewport.
        if (progress < 100 && heading.getBoundingClientRect().top > offset + 2) break
        active = heading.id
      }
      setPosition((previous) => previous.active === active && previous.progress === progress
        ? previous
        : { active, progress })
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  })

  return position
}

export function ReadingProgress(props: { value: number }) {
  return (
    <span
      class="kb-reading-progress"
      role="progressbar"
      aria-label="Reading progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={props.value}
    >
      <svg viewBox="0 0 20 20" width="20" height="20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="7.5" class="kb-progress-track" />
        <circle cx="10" cy="10" r="7.5" pathLength="100" stroke-dasharray="100 100" stroke-dashoffset={100 - props.value} transform="rotate(-90 10 10)" class="kb-progress-fill" />
      </svg>
      <span aria-hidden="true">{props.value}%</span>
    </span>
  )
}

function revealCurrent(container: HTMLElement) {
  const current = container.querySelector<HTMLElement>('[aria-current="location"]')
  if (!current || !container.clientHeight) return
  const bounds = container.getBoundingClientRect()
  const item = current.getBoundingClientRect()
  if (item.top < bounds.top || item.bottom > bounds.bottom) {
    container.scrollTop += item.top - bounds.top - 36
  }
}

export function Toc(props: { headings: Heading[]; active: string; onPick?: () => void; followActive?: boolean }) {
  let nav: HTMLElement | undefined
  createEffect(() => props.active, () => {
    if (props.followActive && nav?.parentElement) revealCurrent(nav.parentElement)
  })
  return (
    <nav ref={(element) => (nav = element)} aria-label="On this page">
      <ul class="kb-toc-list">
        <For each={props.headings}>
          {(heading) => (
            <li>
              <a
                href={'#' + heading.id}
                aria-current={props.active === heading.id ? 'location' : undefined}
                onClick={() => props.onPick?.()}
                class={heading.depth === 3 ? 'kb-toc-link kb-toc-subheading' : 'kb-toc-link'}
              >
                {heading.text}
              </a>
            </li>
          )}
        </For>
      </ul>
    </nav>
  )
}

export function MobileToc(props: { headings: Heading[]; active: string; progress: number }) {
  let panel!: HTMLDivElement
  const heading = () => props.headings.find(({ id }) => id === props.active)
  const label = () => {
    const current = heading()
    return current ? `On this page · Heading level ${current.depth} · ${current.text}` : 'On this page'
  }
  return (
    <div class="kb-toc-mobile">
      <button type="button" class="kb-toc-trigger" popovertarget="kb-note-contents" aria-label={label()}>
        <span class="kb-toc-current">
          <Show when={heading()} keyed fallback={<span class="kb-toc-current-label">On this page</span>}>
            {(current) => (
              <span class="kb-toc-current-label">
                <span class="kb-toc-level" aria-hidden="true">H{current.depth}</span>
                <span class="truncate">{current.text}</span>
              </span>
            )}
          </Show>
        </span>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>
      <ReadingProgress value={props.progress} />
      <div
        ref={panel}
        id="kb-note-contents"
        popover="auto"
        class="kb-toc-panel kb-scroll"
        onToggle={() => {
          if (panel.matches(':popover-open')) revealCurrent(panel)
        }}
      >
        <p class="kb-toc-label">On this page</p>
        <Toc headings={props.headings} active={props.active} onPick={() => panel.hidePopover()} />
      </div>
    </div>
  )
}
