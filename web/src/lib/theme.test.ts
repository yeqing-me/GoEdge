import { beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_HUE,
  DEFAULT_THEME,
  applyTheme,
  applyThemePreviewHue,
  createHueTheme,
  parseThemeHue,
  readCachedTheme,
  themeHue,
} from './theme'

describe('theme color', () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.style.removeProperty('--theme-hue')
  })

  it('parses and creates hue themes', () => {
    expect(parseThemeHue('hue:0')).toBe(0)
    expect(parseThemeHue('hue:360')).toBe(360)
    expect(parseThemeHue('hue:361')).toBeNull()
    expect(parseThemeHue('hue:180:50')).toBeNull()
    expect(parseThemeHue('theme2')).toBeNull()
    expect(createHueTheme(181.6)).toBe('hue:182')
    expect(createHueTheme(-5)).toBe('hue:0')
    expect(createHueTheme(999)).toBe('hue:360')
  })

  it('applies custom hue and persists the theme', () => {
    applyTheme('hue:180')
    expect(document.documentElement.dataset.theme).toBe('custom')
    expect(document.documentElement.style.getPropertyValue('--theme-hue')).toBe('180')
    expect(readCachedTheme()).toBe('hue:180')
    expect(themeHue('hue:180')).toBe(180)
  })

  it('previews hue without changing stored theme', () => {
    applyTheme('hue:180')
    applyThemePreviewHue(90)
    expect(document.documentElement.dataset.theme).toBe('custom')
    expect(document.documentElement.style.getPropertyValue('--theme-hue')).toBe('90')
    expect(readCachedTheme()).toBe('hue:180')
  })

  it('restores default theme and clears custom hue', () => {
    applyTheme('hue:120')
    applyTheme(DEFAULT_THEME)
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME)
    expect(document.documentElement.style.getPropertyValue('--theme-hue')).toBe('')
    expect(readCachedTheme()).toBe(DEFAULT_THEME)
    expect(themeHue(DEFAULT_THEME)).toBe(DEFAULT_HUE)
  })

  it('maps preset themes to their hues', () => {
    expect(themeHue('theme2')).toBe(263)
    expect(themeHue('theme4')).toBe(293)
  })
})
