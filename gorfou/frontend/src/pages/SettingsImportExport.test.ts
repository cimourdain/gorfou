/**
 * Tests of the Settings → Import/Export section: the export through a save dialog, the two-step
 * import (choose, preview, then confirm), the refusal of an invalid file and the reload of the
 * presets and themes after an import. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { open, save } from '@tauri-apps/plugin-dialog'
import {
  collectionGet,
  collectionReplace,
  elementsExport,
  elementsImport,
  fileReadText,
  fileWriteText,
  storageLoad
} from '../commands'
import { createTemplateApp } from '../app'
import { buildExport } from '../exchange'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }))
vi.mock('../commands', () => ({
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn(),
  collectionReplace: vi.fn(),
  elementsExport: vi.fn(),
  elementsImport: vi.fn(),
  fileReadText: vi.fn(),
  fileWriteText: vi.fn(),
  listElements: vi.fn(async () => []),
  storageLoad: vi.fn(),
  storageSave: vi.fn(),
  storageDelete: vi.fn()
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(collectionGet).mockReset().mockResolvedValue({ items: [], deletions: [] })
  vi.mocked(collectionReplace).mockReset()
  vi.mocked(elementsExport).mockReset().mockResolvedValue({ elements: [], deletions: [] })
  vi.mocked(elementsImport).mockReset()
  vi.mocked(fileReadText).mockReset()
  vi.mocked(fileWriteText).mockReset()
  vi.mocked(storageLoad).mockReset().mockResolvedValue(null)
  vi.mocked(open).mockReset()
  vi.mocked(save).mockReset()
})

/**
 * Mounts the application on the import and export settings.
 *
 * @returns the element holding the application.
 * @example
 * const root = await mountPage()
 */
async function mountPage() {
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.router.push('/settings/import-export')
  await flushPromises()
  return root
}

const click = async (el: Element | null | undefined) => {
  ;(el as HTMLElement).click()
  await flushPromises()
}
const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text))

describe('Settings → Import/Export', () => {
  it('exports the chosen parts to the file picked in the save dialog', async () => {
    vi.mocked(save).mockResolvedValue('/tmp/out.json')
    const root = await mountPage()
    const [presets, , , data] = [
      ...root.querySelectorAll<HTMLInputElement>('section[aria-label="Export"] input')
    ]
    expect(presets.checked).toBe(true) // every part is on by default
    data.checked = false
    data.dispatchEvent(new Event('change'))
    await click(button(root, 'Export settings'))
    expect(vi.mocked(save).mock.calls[0][0]?.defaultPath).toMatch(
      /^gorfou-settings-\d{8}-\d{6}\.json$/
    )
    const [path, text] = vi.mocked(fileWriteText).mock.calls[0]
    expect(path).toBe('/tmp/out.json')
    const file = JSON.parse(text)
    expect(file.formatVersion).toBe(2)
    expect(file.presets).toBeDefined()
    expect(file.data).toBeUndefined()
    expect(elementsExport).not.toHaveBeenCalled()
    expect(root.querySelector('.exchange-note')?.textContent).toContain('exported')
  })

  it('writes nothing when the save dialog is cancelled', async () => {
    vi.mocked(save).mockResolvedValue(null)
    const root = await mountPage()
    await click(button(root, 'Export settings'))
    expect(fileWriteText).not.toHaveBeenCalled()
  })

  it('shows what a file holds, and changes nothing until it is confirmed', async () => {
    const file = buildExport({
      presets: {
        items: [{ id: 'a', modified: 1, data: { name: 'A', state: {} } }],
        deletions: []
      },
      data: { elements: [{ id: 'e', title: 'E', values: {}, modified: 2 }], deletions: [] }
    })
    vi.mocked(open).mockResolvedValue('/tmp/in.json')
    vi.mocked(fileReadText).mockResolvedValue(JSON.stringify(file))
    const root = await mountPage()
    await click(button(root, 'Choose a file'))
    const preview = root.querySelector('.exchange-preview')!
    expect(preview.textContent).toContain('1 preset(s)')
    expect(preview.textContent).toContain('1 element(s)')
    expect(preview.textContent).not.toContain('custom theme')
    expect(collectionReplace).not.toHaveBeenCalled()
    expect(elementsImport).not.toHaveBeenCalled()
    await click(button(root, 'Import and replace'))
    expect(collectionReplace).toHaveBeenCalledWith('presets', file.presets)
    expect(elementsImport).toHaveBeenLastCalledWith(file.data)
    expect(root.querySelector('.exchange-note')?.textContent).toContain('Imported: presets, data')
    expect(root.querySelector('.exchange-preview')).toBeNull()
  })

  it('refuses an invalid file whole, with the reason', async () => {
    vi.mocked(open).mockResolvedValue('/tmp/in.json')
    vi.mocked(fileReadText).mockResolvedValue(JSON.stringify({ formatVersion: 7, app: 'gorfou' }))
    const root = await mountPage()
    await click(button(root, 'Choose a file'))
    expect(root.querySelector('.exchange-error')?.textContent).toContain('version 7')
    expect(root.querySelector('.exchange-preview')).toBeNull()
    expect(collectionReplace).not.toHaveBeenCalled()
  })

  it('lets the user import only some parts of the file, and says when the import failed', async () => {
    const file = buildExport({
      presets: { items: [], deletions: [] },
      customThemes: { items: [], deletions: [] }
    })
    vi.mocked(open).mockResolvedValue('/tmp/in.json')
    vi.mocked(fileReadText).mockResolvedValue(JSON.stringify(file))
    const root = await mountPage()
    await click(button(root, 'Choose a file'))
    const themes = root.querySelector<HTMLInputElement>('input[aria-label="Import customThemes"]')!
    themes.checked = false
    themes.dispatchEvent(new Event('change'))
    await flushPromises()
    vi.mocked(collectionReplace).mockRejectedValueOnce(new Error('disk full'))
    await click(button(root, 'Import and replace'))
    expect(root.querySelector('.exchange-error')?.textContent).toContain('nothing was changed')
    expect(vi.mocked(collectionReplace).mock.calls.map((c) => c[0])).not.toContain('custom-themes')
  })
})
