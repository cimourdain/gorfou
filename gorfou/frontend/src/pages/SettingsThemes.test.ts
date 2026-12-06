/**
 * Tests of the Settings → Themes section: the gallery of themes with live previews, choosing a
 * theme, creating a custom theme in Basic and Advanced modes, and deleting it. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import {
  collectionGet,
  collectionPut,
  collectionRemove,
  storageLoad,
  storageSave
} from '../commands'
import { createTemplateApp } from '../app'
import type { AppCustomization } from '../entries'

vi.mock('../commands', () => ({
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn(),
  storageLoad: vi.fn(),
  storageSave: vi.fn(),
  listElements: vi.fn(async () => [])
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(collectionGet).mockReset().mockResolvedValue({ items: [], deletions: [] })
  vi.mocked(collectionPut).mockReset()
  vi.mocked(collectionRemove).mockReset()
  vi.mocked(storageLoad).mockReset().mockResolvedValue(null)
  vi.mocked(storageSave).mockReset()
})

/**
 * Mounts the application on the themes settings.
 *
 * @param customization - what the repository changes.
 * @returns the element holding the application.
 * @example
 * const root = await mountThemes()
 */
async function mountThemes(customization: AppCustomization = {}) {
  const started = createTemplateApp(customization, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  await started.themeStore.load()
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.router.push('/settings/themes')
  await flushPromises()
  return { root, store: started.themeStore }
}

/**
 * Types in an input.
 *
 * @param input - the element.
 * @param value - the text.
 * @example
 * await type(input, 'red')
 */
async function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

const click = async (el: Element | null) => {
  ;(el as HTMLElement).click()
  await flushPromises()
}

describe('Settings → Themes', () => {
  it('shows a tile per theme with its preview, the one in use marked', async () => {
    const { root } = await mountThemes()
    const tiles = [...root.querySelectorAll('.themes-tile')]
    expect(tiles).toHaveLength(12)
    expect(tiles.map((t) => t.querySelector('.themes-name')?.textContent)[0]).toBe(
      'Catppuccin Frappé'
    )
    expect(root.querySelectorAll('.themes-tile--active')).toHaveLength(1)
    expect(tiles[0].querySelector('.theme-preview')?.getAttribute('style')).toContain(
      '--color-accent'
    )
    expect(tiles[0].querySelectorAll('[data-preview]')).toHaveLength(5)
  })

  it('applies a theme when its tile is clicked, and remembers it', async () => {
    const { root, store } = await mountThemes()
    await click(root.querySelector('[data-theme="catppuccin-latte"] .themes-choose'))
    expect(store.active.value.id).toBe('catppuccin-latte')
    expect(storageSave).toHaveBeenCalledWith('theme', { selectedTheme: 'catppuccin-latte' })
    expect(root.querySelector('.themes-tile--active')?.getAttribute('data-theme')).toBe(
      'catppuccin-latte'
    )
  })

  it('creates a custom theme in Basic mode, from the theme in use, and lists it last', async () => {
    const { root, store } = await mountThemes()
    await click(root.querySelector('.themes-create'))
    const create = root.querySelector<HTMLButtonElement>('.editor-actions button[type="submit"]')!
    expect(create.disabled).toBe(true) // no name yet
    await type(root.querySelector<HTMLInputElement>('.editor-name')!, 'Mine')
    const accent = root.querySelector<HTMLInputElement>('input[aria-label="--color-accent"]')!
    expect(accent.value).toBe('#8caaee')
    await type(accent, '#ff0000')
    expect(root.querySelector('.editor-preview')?.getAttribute('style')).toContain('#ff0000')
    await click(create)
    expect(store.active.value.name).toBe('Mine')
    expect(collectionPut).toHaveBeenCalledWith(
      'custom-themes',
      'mine',
      expect.objectContaining({ tokens: expect.objectContaining({ '--color-accent': '#ff0000' }) })
    )
    const names = [...root.querySelectorAll('.themes-name')].map((n) => n.textContent)
    expect(names[names.length - 1]).toBe('Mine')
    expect(root.querySelector('.theme-editor')).toBeNull()
  })

  it('blocks an invalid color in Basic mode', async () => {
    const { root } = await mountThemes()
    await click(root.querySelector('.themes-create'))
    await type(root.querySelector<HTMLInputElement>('.editor-name')!, 'Bad')
    await type(root.querySelector<HTMLInputElement>('input[aria-label="--color-text"]')!, 'nope1')
    expect(root.querySelector('.editor-errors')?.textContent).toContain('--color-text')
    expect(
      root.querySelector<HTMLButtonElement>('.editor-actions button[type="submit"]')!.disabled
    ).toBe(true)
  })

  it('keeps what was set when switching modes, and reports an invalid declaration', async () => {
    const { root } = await mountThemes()
    await click(root.querySelector('.themes-create'))
    await type(
      root.querySelector<HTMLInputElement>('input[aria-label="--color-accent"]')!,
      '#123456'
    )
    await click([...root.querySelectorAll('.editor-modes button')][1])
    const text = root.querySelector<HTMLTextAreaElement>('.editor-text')!
    expect(text.value).toContain('--color-accent: #123456;')
    await type(text, `${text.value}\n--color-text: nope1;\n--wrong: 1;`)
    const errors = [...root.querySelectorAll('.editor-errors li')].map((e) => e.textContent)
    expect(errors).toEqual([
      '"nope1" is not a valid value for --color-text.',
      'Unknown token "--wrong".'
    ])
    expect(root.querySelector('.editor-reference')).not.toBeNull()
    await type(text, text.value.replace('--color-accent: #123456;', '--color-accent: #654321;'))
    await click([...root.querySelectorAll('.editor-modes button')][0])
    expect(root.querySelector<HTMLInputElement>('input[aria-label="--color-accent"]')!.value).toBe(
      '#654321'
    )
  })

  it('deletes a custom theme only, and the default comes back when it was in use', async () => {
    vi.mocked(collectionGet).mockResolvedValue({
      items: [
        {
          id: 'mine',
          modified: 1,
          data: { name: 'Mine', scheme: 'dark', tokens: { '--color-accent': '#ff0000' } }
        }
      ],
      deletions: []
    })
    vi.mocked(storageLoad).mockResolvedValue({ selectedTheme: 'mine' })
    const { root, store } = await mountThemes()
    expect(root.querySelectorAll('.themes-delete')).toHaveLength(1)
    expect(store.active.value.id).toBe('mine')
    await click(root.querySelector('.themes-delete'))
    expect(collectionRemove).toHaveBeenCalledWith('custom-themes', 'mine')
    expect(store.active.value.id).toBe('catppuccin-frappe')
    expect(root.querySelectorAll('.themes-tile')).toHaveLength(12)
  })

  it("shows the application's tokens in the editor", async () => {
    const { root } = await mountThemes({
      themeExtension: {
        tokens: [{ name: '--app-glow', label: 'Glow', fallback: '--color-accent' }]
      }
    })
    await click(root.querySelector('.themes-create'))
    expect(root.querySelector<HTMLInputElement>('input[aria-label="--app-glow"]')!.value).toBe(
      '#8caaee'
    )
  })
})
