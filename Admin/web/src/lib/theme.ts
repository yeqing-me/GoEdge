export const DEFAULT_THEME = 'theme1'
export const DEFAULT_HUE = 260
export const THEME_STORAGE_KEY = 'goedge_theme'

const PRESET_HUES: Record<string, number> = {
  theme1: DEFAULT_HUE,
  theme2: 263,
  theme3: 162,
  theme4: 293,
  theme5: 352,
  theme6: 58,
  theme7: 222,
}

function normalizeHue(hue: number): number {
  if (!Number.isFinite(hue)) {
    return DEFAULT_HUE
  }
  return Math.min(360, Math.max(0, Math.round(hue)))
}

export function parseThemeHue(theme: string): number | null {
  const match = /^hue:(\d{1,3})$/.exec(theme)
  if (!match) {
    return null
  }
  const hue = Number(match[1])
  if (!Number.isInteger(hue) || hue < 0 || hue > 360) {
    return null
  }
  return hue
}

export function createHueTheme(hue: number): string {
  return `hue:${normalizeHue(hue)}`
}

export function themeHue(theme: string): number {
  const hue = parseThemeHue(theme)
  if (hue !== null) {
    return hue
  }
  return PRESET_HUES[theme] ?? DEFAULT_HUE
}

export function readCachedTheme(): string {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

function applyHueVariables(hue: number) {
  const root = document.documentElement
  root.dataset.theme = 'custom'
  root.style.setProperty('--theme-hue', String(hue))
}

export function applyThemePreviewHue(hue: number): void {
  if (!Number.isFinite(hue)) {
    return
  }
  applyHueVariables(normalizeHue(hue))
}

export function applyTheme(theme: string): void {
  const normalized = theme || DEFAULT_THEME
  const root = document.documentElement
  const hue = parseThemeHue(normalized)
  if (hue !== null) {
    applyHueVariables(hue)
  } else {
    root.dataset.theme = normalized
    root.style.removeProperty('--theme-hue')
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, normalized)
  } catch {}
}
