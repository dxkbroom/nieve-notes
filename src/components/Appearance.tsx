import { For, createSignal, onSettled } from 'solid-js'
import { APPEARANCE_CHANGE, DARK_QUERY, DEFAULT_PALETTE, MODES, PALETTES, isPalette, readAppearance, setAppearance, type Mode, type Palette } from '~/lib/appearance.ts'

export function Appearance(props: { id?: string }) {
  const menuId = () => props.id ?? 'kb-appearance'
  const [palette, setPalette] = createSignal<Palette>(DEFAULT_PALETTE)
  const [mode, setMode] = createSignal<Mode>('system')
  const [systemDark, setSystemDark] = createSignal(false)
  const dark = () => mode() === 'dark' || (mode() === 'system' && systemDark())
  const changeMode = (value: Mode) => {
    setMode(value)
    setAppearance(palette(), value)
  }
  let menu!: HTMLDivElement

  onSettled(() => {
    const syncAppearance = () => {
      const saved = readAppearance()
      setPalette(saved.palette)
      setMode(saved.mode)
    }
    syncAppearance()
    window.addEventListener(APPEARANCE_CHANGE, syncAppearance)
    const media = matchMedia(DARK_QUERY)
    const sync = () => setSystemDark(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => {
      media.removeEventListener('change', sync)
      window.removeEventListener(APPEARANCE_CHANGE, syncAppearance)
    }
  })

  return (
    <div class="flex shrink-0 items-center gap-2">
      <button
        type="button"
        class="kb-mode-switch"
        role="switch"
        aria-label="Dark mode"
        aria-checked={dark() ? 'true' : 'false'}
        title={dark() ? 'Switch to light mode' : 'Switch to dark mode'}
        onClick={() => changeMode(dark() ? 'light' : 'dark')}
      >
        <span class="kb-mode-sky" aria-hidden="true" />
        <span class="kb-mode-orbit" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round">
            <circle cx="10" cy="10" r="3" />
            <path d="M10 3v1.5m0 11V17M3 10h1.5m11 0H17M5.05 5.05l1.06 1.06m7.78 7.78 1.06 1.06m0-9.9-1.06 1.06m-7.78 7.78-1.06 1.06"/>
          </svg>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round">
            <path d="M15.9 12.35A6.4 6.4 0 0 1 7.65 4.1a6.4 6.4 0 1 0 8.25 8.25Z"/>
          </svg>
        </span>
      </button>
      <button
        type="button"
        popovertarget={menuId()}
        aria-label="Site appearance"
        title="Site appearance"
        class="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
      >
        <svg viewBox="0 0 20 20" class="size-[18px]" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M10 2.5a7.5 7.5 0 1 0 0 15h1.2a1.8 1.8 0 0 0 1.3-3 1.4 1.4 0 0 1 1-2.4H15a2.5 2.5 0 0 0 2.5-2.5A7.5 7.5 0 0 0 10 2.5Z"/>
          <path stroke-linecap="round" d="M6.1 7.4h.01M10 5.7h.01M13.9 7.4h.01M5.5 11.3h.01"/>
        </svg>
      </button>
      <div ref={menu} id={menuId()} popover="auto" class="kb-theme-menu" role="group" aria-label="Site appearance">
        <div class="kb-theme-title">Appearance</div>
        <div class="mb-1 grid grid-cols-3 gap-0.5 rounded-md bg-zinc-950 p-0.5" role="group" aria-label="Color mode">
          <For each={MODES}>{(value) => (
            <button
              type="button"
              aria-pressed={mode() === value ? 'true' : 'false'}
              onClick={() => changeMode(value)}
              class="cursor-pointer rounded px-2 py-1.5 capitalize hover:bg-zinc-800 aria-pressed:bg-zinc-800 aria-pressed:text-zinc-100"
            >{value}</button>
          )}</For>
        </div>
        <div class="kb-theme-title">Site palette</div>
        <For each={Object.keys(PALETTES).filter(isPalette)}>{(value) => (
          <button
            type="button"
            class="kb-theme-option"
            aria-pressed={palette() === value ? 'true' : 'false'}
            onClick={() => {
              setPalette(value)
              setAppearance(value, mode())
              menu.hidePopover()
            }}
          >
            <span class="kb-theme-swatch" data-palette={value} aria-hidden="true">
              <span /><span /><span />
            </span>
            {PALETTES[value].name}
          </button>
        )}</For>
      </div>
    </div>
  )
}
