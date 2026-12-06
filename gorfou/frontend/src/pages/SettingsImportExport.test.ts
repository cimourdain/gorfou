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
  securityStatus,
  storageLoad,
  textIsSealed,
  textOpen,
  textSeal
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
  textIsSealed: vi.fn(),
  textOpen: vi.fn(),
  textSeal: vi.fn(),
  securityStatus: vi.fn(),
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
  vi.mocked(textIsSealed).mockReset().mockResolvedValue(false)
  vi.mocked(textOpen).mockReset()
  vi.mocked(textSeal).mockReset().mockImplementation(async (text) => `sealed:${text.length}`)
  vi.mocked(securityStatus).mockReset().mockResolvedValue({ enabled: false, unlocked: true })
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

  /**
   * Types into the field of a label.
   *
   * @param root - the element to search.
   * @param label - the start of the label's text.
   * @param value - what to type.
   * @example
   * await typeIn(root, 'Password', 'secret')
   */
  async function typeIn(root: HTMLElement, label: string, value: string): Promise<void> {
    const input = [...root.querySelectorAll('label')]
      .find((l) => l.textContent?.trim().startsWith(label))
      ?.querySelector('input')
    if (!input) throw new Error(`no field ${label}`)
    input.value = value
    input.dispatchEvent(new Event('input'))
    await flushPromises()
  }

  it('protects the export with a password of its own, confirmed, never the application one', async () => {
    vi.mocked(save).mockResolvedValue('/tmp/out.json')
    const root = await mountPage()
    const protect = [...root.querySelectorAll('label')].find((l) =>
      l.textContent?.includes('Protect with a password')
    )!.querySelector('input')!
    expect(protect.checked).toBe(false) // off by default
    protect.checked = true
    protect.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(root.textContent).toContain("can't be recovered")
    await typeIn(root, 'Password for this file', 'file password')
    await typeIn(root, 'Confirm', 'another one')
    await click(button(root, 'Export settings'))
    expect(root.querySelector('.exchange-error')?.textContent).toContain('differ')
    expect(save).not.toHaveBeenCalled()
    await typeIn(root, 'Confirm', 'file password')
    await click(button(root, 'Export settings'))
    expect(textSeal).toHaveBeenCalledWith(expect.stringContaining('formatVersion'), 'file password')
    expect(vi.mocked(fileWriteText).mock.calls[0][1]).toMatch(/^sealed:/)
  })

  it('warns that a clear export is readable while the application data is encrypted', async () => {
    vi.mocked(securityStatus).mockResolvedValue({ enabled: true, unlocked: true })
    const root = await mountPage()
    expect(root.querySelector('[data-test="clear-warning"]')?.textContent).toContain('readable')
  })

  it('asks for the password of a protected file, allows another try and then shows it', async () => {
    const file = buildExport({ presets: { items: [], deletions: [] } })
    vi.mocked(open).mockResolvedValue('/tmp/in.json')
    vi.mocked(fileReadText).mockResolvedValue('protected text')
    vi.mocked(textIsSealed).mockResolvedValue(true)
    vi.mocked(textOpen)
      .mockRejectedValueOnce('wrong password')
      .mockResolvedValueOnce(JSON.stringify(file))
    const root = await mountPage()
    await click(button(root, 'Choose a file'))
    expect(root.textContent).toContain('is protected by a password')
    expect(root.textContent).not.toContain('Import and replace')
    await typeIn(root, 'Password', 'nope')
    await click(button(root, 'Open the file'))
    expect(root.querySelector('.exchange-error')?.textContent).toContain('Wrong password')
    await typeIn(root, 'Password', 'file password')
    await click(button(root, 'Open the file'))
    expect(textOpen).toHaveBeenLastCalledWith('protected text', 'file password')
    expect(root.textContent).toContain('Import and replace')
  })

  it('refuses a damaged protected file whole, without asking again', async () => {
    vi.mocked(open).mockResolvedValue('/tmp/in.json')
    vi.mocked(fileReadText).mockResolvedValue('protected text')
    vi.mocked(textIsSealed).mockResolvedValue(true)
    vi.mocked(textOpen).mockRejectedValue('the encrypted data is damaged or was altered: x')
    const root = await mountPage()
    await click(button(root, 'Choose a file'))
    await typeIn(root, 'Password', 'file password')
    await click(button(root, 'Open the file'))
    expect(root.querySelector('.exchange-error')?.textContent).toContain('refused')
    expect(root.textContent).not.toContain('Open the file')
    expect(root.textContent).not.toContain('Import and replace')
  })
})
