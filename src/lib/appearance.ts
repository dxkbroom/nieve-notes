export const PALETTES = {
  'catppuccin-mocha': { name: 'Catppuccin', light: 'catppuccin-latte', darkName: 'Mocha', lightName: 'Latte', colors: ['#1e1e2e', '#cba6f7', '#a6e3a1', '#89b4fa'] },
  'tokyo-night': { name: 'Tokyo Night', light: 'one-light', darkName: '', lightName: 'One Light', colors: ['#1a1b26', '#bb9af7', '#9ece6a', '#7aa2f7'] },
  'kanagawa-wave': { name: 'Kanagawa', light: 'kanagawa-lotus', darkName: 'Wave', lightName: 'Lotus', colors: ['#1f1f28', '#957fb8', '#98bb6c', '#7e9cd8'] },
  'gruvbox-dark-medium': { name: 'Gruvbox', light: 'gruvbox-light-medium', darkName: 'Dark', lightName: 'Light', colors: ['#282828', '#d3869b', '#b8bb26', '#fabd2f'] },
  'everforest-dark': { name: 'Everforest', light: 'everforest-light', darkName: 'Dark', lightName: 'Light', colors: ['#2d353b', '#d699b6', '#a7c080', '#7fbbb3'] },
} as const

export type Palette = keyof typeof PALETTES
export const DEFAULT_PALETTE: Palette = 'catppuccin-mocha'
export const MODES = ['system', 'light', 'dark'] as const
export type Mode = typeof MODES[number]

const PALETTE_KEY = 'nieve-notes:palette'
const MODE_KEY = 'nieve-notes:mode'
export const APPEARANCE_CHANGE = 'nieve-appearance-change'
export const DARK_QUERY = '(prefers-color-scheme: dark)'

export function isPalette(value: string | null | undefined): value is Palette {
  return !!value && Object.hasOwn(PALETTES, value)
}

export function readAppearance() {
  const { palette, mode } = document.documentElement.dataset
  return {
    palette: isPalette(palette) ? palette : DEFAULT_PALETTE,
    mode: MODES.find((value) => value === mode) ?? 'system',
  }
}

export function setAppearance(palette: Palette, mode: Mode) {
  Object.assign(document.documentElement.dataset, { palette, mode })
  try {
    localStorage.setItem(PALETTE_KEY, palette)
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // Keep the current page preference if storage is unavailable.
  }
  window.dispatchEvent(new Event(APPEARANCE_CHANGE))
}

export const APPEARANCE_INIT = `try{
  const palette=localStorage.getItem('${PALETTE_KEY}');
  const mode=localStorage.getItem('${MODE_KEY}');
  if(${JSON.stringify(Object.keys(PALETTES))}.includes(palette))document.documentElement.dataset.palette=palette;
  if(${JSON.stringify(MODES)}.includes(mode))document.documentElement.dataset.mode=mode;
}catch{}`
