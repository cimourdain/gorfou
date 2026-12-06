/**
 * Tests of the themes store and of the application's theme extension: loading, choosing and
 * remembering a theme, custom themes, the tokens and style rules applied to the page, and the
 * extension's checks. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  collectionGet,
  collectionPut,
  collectionRemove,
  storageLoad,
  storageSave
} from './commands'
import { checkExtension, resolveTokens, ThemeExtensionError, type ThemeExtension } from './theme'
import { createThemeStore, isTokenValue, themeId } from './themeStore'
import { DEFAULT_THEME_ID, INCLUDED_THEMES } from './themes'
import { parseDeclarations, serializeDeclarations } from './themeEditing'

vi.mock('./commands', () => ({
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn(),
  storageLoad: vi.fn(),
  storageSave: vi.fn()
}))

const extension: ThemeExtension = {
  tokens: [
    {
      name: '--app-heading',
      label: 'Heading',
      fallback: '--color-accent',
      values: { 'nord-frost': '#ff0000' }
    }
  ],
  overrides: { 'nord-frost': { '--color-scrollbar': '#00ff00' } },
  styles: 'h1 { color: var(--app-heading); }'
}

beforeEach(() => {
  vi.mocked(collectionGet).mockReset().mockResolvedValue({ items: [], deletions: [] })
  vi.mocked(collectionPut).mockReset()
  vi.mocked(collectionRemove).mockReset()
  vi.mocked(storageLoad).mockReset().mockResolvedValue(null)
  vi.mocked(storageSave).mockReset()
  document.documentElement.removeAttribute('style')
  document.head.querySelectorAll('style[data-app-theme-styles]').forEach((e) => e.remove())
})

describe('createThemeStore', () => {
  it('uses Catppuccin Frappé when nothing is saved, and applies it to the page', async () => {
    const store = createThemeStore()
    await store.load()
    expect(store.active.value.id).toBe(DEFAULT_THEME_ID)
    expect(document.documentElement.style.getPropertyValue('--color-background')).toBe('#303446')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(store.themes.value).toHaveLength(12)
  })

  it('restores the saved choice, and falls back when that theme no longer exists', async () => {
    vi.mocked(storageLoad).mockResolvedValue({ selectedTheme: 'nord-snow-storm' })
    const store = createThemeStore()
    await store.load()
    expect(store.active.value.id).toBe('nord-snow-storm')
    expect(document.documentElement.style.colorScheme).toBe('light')
    vi.mocked(storageLoad).mockResolvedValue({ selectedTheme: 'gone' })
    const other = createThemeStore()
    await other.load()
    expect(other.active.value.id).toBe(DEFAULT_THEME_ID)
  })

  it('applies and saves a theme at once, and refuses an unknown one', async () => {
    const store = createThemeStore()
    await store.load()
    await store.select('tokyo-night')
    expect(document.documentElement.style.getPropertyValue('--color-background')).toBe('#1a1b26')
    expect(storageSave).toHaveBeenCalledWith('theme', { selectedTheme: 'tokyo-night' })
    await expect(store.select('nope')).rejects.toThrow('Unknown theme')
  })

  it("lists the application's themes after the included ones, then the custom ones", async () => {
    const mine = { ...INCLUDED_THEMES[0], id: 'mine', name: 'Mine' }
    vi.mocked(collectionGet).mockResolvedValue({
      items: [
        {
          id: 'custom',
          modified: 5,
          data: { name: 'Custom', scheme: 'light', tokens: INCLUDED_THEMES[1].tokens }
        },
        { id: 'bad', modified: 5, data: { name: 'Broken' } }
      ],
      deletions: []
    })
    const store = createThemeStore([mine])
    await store.load()
    expect(store.themes.value.map((t) => t.id).slice(-3)).toEqual([
      'tokyo-night-light',
      'mine',
      'custom'
    ])
  })

  it('creates a custom theme, saves it, uses it, and deletes it back to the default', async () => {
    const store = createThemeStore()
    await store.load()
    const theme = await store.createCustom('My Theme', 'light', { ...INCLUDED_THEMES[1].tokens })
    expect(theme.id).toBe('my-theme')
    expect(collectionPut).toHaveBeenCalledWith(
      'custom-themes',
      'my-theme',
      expect.objectContaining({ name: 'My Theme', scheme: 'light' })
    )
    expect(store.active.value.id).toBe('my-theme')
    await store.deleteCustom('my-theme')
    expect(collectionRemove).toHaveBeenCalledWith('custom-themes', 'my-theme')
    expect(store.active.value.id).toBe(DEFAULT_THEME_ID)
    await expect(store.deleteCustom(DEFAULT_THEME_ID)).rejects.toThrow('not a custom theme')
  })

  it("sets the application's tokens and rules on the page", async () => {
    vi.mocked(storageLoad).mockResolvedValue({ selectedTheme: 'nord-frost' })
    const store = createThemeStore([], extension)
    await store.load()
    const style = document.documentElement.style
    expect(style.getPropertyValue('--app-heading')).toBe('#ff0000')
    expect(style.getPropertyValue('--color-scrollbar')).toBe('#00ff00')
    expect(document.head.querySelector('style[data-app-theme-styles]')?.textContent).toContain(
      'var(--app-heading)'
    )
  })
})

describe('resolveTokens and checkExtension', () => {
  it('falls back to a template token for a theme with no value, and keeps a custom value', () => {
    const latte = INCLUDED_THEMES[1]
    expect(resolveTokens(latte, extension)['--app-heading']).toBe(latte.tokens['--color-accent'])
    const custom = { ...latte, id: 'c', tokens: { ...latte.tokens, '--app-heading': '#123456' } }
    expect(resolveTokens(custom, extension)['--app-heading']).toBe('#123456')
  })

  it('still works for a theme the extension never heard of', () => {
    const resolved = resolveTokens({ ...INCLUDED_THEMES[0], id: 'later' }, extension)
    expect(resolved['--app-heading']).toBe(INCLUDED_THEMES[0].tokens['--color-accent'])
    expect(resolved['--color-scrollbar']).toBe(INCLUDED_THEMES[0].tokens['--color-scrollbar'])
  })

  it('fails on an unknown theme, an unknown token or a bad name', () => {
    const ids = ['a']
    expect(() => checkExtension({ overrides: { b: { '--color-text': '#000000' } } }, ids)).toThrow(
      /unknown theme "b"/
    )
    expect(() =>
      checkExtension({ overrides: { a: { '--color-nope': '#000000' } as never } }, ids)
    ).toThrow(ThemeExtensionError)
    expect(() =>
      checkExtension({ tokens: [{ name: '--x', label: 'x', fallback: '--color-text' }] }, ids)
    ).toThrow(/--app-/)
    expect(() =>
      checkExtension(
        {
          tokens: [{ name: '--app-x', label: 'x', fallback: '--color-text', values: { z: '#fff' } }]
        },
        ids
      )
    ).toThrow(/unknown theme "z"/)
    expect(() => createThemeStore([], { overrides: { zzz: {} } })).toThrow(ThemeExtensionError)
  })
})

describe('the editing helpers', () => {
  it('makes unique identifiers from names', () => {
    expect(themeId('My Theme!', ['my-theme'])).toBe('my-theme-2')
    expect(themeId('2026', [])).toBe('theme-2026')
    expect(themeId('???', [])).toBe('theme')
  })

  it('accepts a CSS color for a template token and any plain text for an application one', () => {
    expect(isTokenValue('--color-accent', '#8caaee')).toBe(true)
    expect(isTokenValue('--color-accent', 'rebeccapurple')).toBe(true)
    expect(isTokenValue('--color-accent', 'not a color')).toBe(false)
    expect(isTokenValue('--color-accent', 'red; x')).toBe(false)
    expect(isTokenValue('--app-glow', '0 0 4px red')).toBe(true)
    expect(isTokenValue('--app-glow', '')).toBe(false)
  })

  it('converts declarations both ways, keeping the valid ones and reporting the others', () => {
    const text = serializeDeclarations({ '--color-accent': '#8caaee', '--color-text': 'white' })
    expect(parseDeclarations(text, ['--color-accent', '--color-text']).values).toEqual({
      '--color-accent': '#8caaee',
      '--color-text': 'white'
    })
    const { values, errors } = parseDeclarations(
      '--color-accent: #111111;\n--x: 1;\nnonsense\n--color-text: nope nope;',
      ['--color-accent', '--color-text']
    )
    expect(values).toEqual({ '--color-accent': '#111111' })
    expect(errors).toHaveLength(3)
  })
})
