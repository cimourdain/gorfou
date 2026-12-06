/**
 * Tests of the application's themes: "Gruvbox Light" is light, has a stable identifier, gives a
 * value to every token (a test fails when one has none) and uses Gruvbox's published light colors.
 * Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { THEME_TOKENS, missingTokens } from '@template/frontend'
import { gruvboxLight, themes } from './themes'

describe('the application themes', () => {
  it('declare Gruvbox Light, a light theme with a stable identifier', () => {
    expect(themes).toEqual([gruvboxLight])
    expect(gruvboxLight.id).toBe('gruvbox-light')
    expect(gruvboxLight.name).toBe('Gruvbox Light')
    expect(gruvboxLight.scheme).toBe('light')
  })

  it('give a value to every token', () => {
    for (const theme of themes) {
      expect(missingTokens(theme), theme.id).toEqual([])
      for (const token of THEME_TOKENS) expect(theme.tokens[token]).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it("use Gruvbox's published light palette", () => {
    expect(gruvboxLight.tokens).toEqual({
      '--color-background': '#fbf1c7',
      '--color-text': '#3c3836',
      '--color-accent': '#076678',
      '--color-border': '#d5c4a1'
    })
  })
})

describe('missingTokens', () => {
  it('names a token with no value or a blank one', () => {
    const broken = {
      ...gruvboxLight,
      tokens: { ...gruvboxLight.tokens, '--color-accent': '', '--color-border': '  ' }
    }
    expect(missingTokens(broken)).toEqual(['--color-accent', '--color-border'])
  })
})
