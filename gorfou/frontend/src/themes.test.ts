/**
 * Tests of the included themes: the twelve themes in order, with unique identifiers, a color scheme
 * and a value for every token, a text readable on its background in each, and Catppuccin Frappé as
 * the default. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { THEME_TOKENS, missingTokens } from './theme'
import { DEFAULT_THEME_ID, INCLUDED_THEMES } from './themes'

/**
 * Gives the relative luminance of a `#rrggbb` color.
 *
 * @param hex - the color.
 * @returns its luminance, from 0 (black) to 1 (white).
 * @example
 * luminance('#ffffff') // 1
 */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Gives the contrast ratio of two `#rrggbb` colors.
 *
 * @param a - a color.
 * @param b - another.
 * @returns the ratio, from 1 to 21.
 * @example
 * contrast('#000000', '#ffffff') // 21
 */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('the included themes', () => {
  it('are the twelve themes, in order, with Catppuccin Frappé first', () => {
    expect(INCLUDED_THEMES.map((theme) => theme.name)).toEqual([
      'Catppuccin Frappé',
      'Catppuccin Latte',
      'Catppuccin Macchiato',
      'Catppuccin Mocha',
      'Nord Snow Storm',
      'Nord Frost',
      'Nord Aurora',
      'Gruvbox Material dark',
      'Gruvbox Material light',
      'Tokyo Night',
      'Tokyo Night Storm',
      'Tokyo Night Light'
    ])
    expect(INCLUDED_THEMES[0].id).toBe(DEFAULT_THEME_ID)
  })

  it('have unique, valid identifiers and a declared color scheme', () => {
    const ids = INCLUDED_THEMES.map((theme) => theme.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const theme of INCLUDED_THEMES) {
      expect(theme.id, theme.name).toMatch(/^[a-z][a-z0-9-]*$/)
      expect(['light', 'dark']).toContain(theme.scheme)
    }
    const light = INCLUDED_THEMES.filter((t) => t.scheme === 'light').map((t) => t.id)
    expect(light).toEqual([
      'catppuccin-latte',
      'nord-snow-storm',
      'gruvbox-material-light',
      'tokyo-night-light'
    ])
  })

  it('give a color to every token, and nothing else', () => {
    for (const theme of INCLUDED_THEMES) {
      expect(missingTokens(theme), theme.id).toEqual([])
      expect(Object.keys(theme.tokens).sort(), theme.id).toEqual([...THEME_TOKENS].sort())
      for (const token of THEME_TOKENS) expect(theme.tokens[token]).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('keep the text readable on the background, the surface and the hover color', () => {
    for (const theme of INCLUDED_THEMES) {
      const t = theme.tokens
      for (const under of [t['--color-background'], t['--color-surface'], t['--color-hover']]) {
        expect(contrast(t['--color-text'], under), theme.id).toBeGreaterThanOrEqual(4.5)
      }
      expect(
        contrast(t['--color-accent'], t['--color-background']),
        theme.id
      ).toBeGreaterThanOrEqual(3)
    }
  })
})
