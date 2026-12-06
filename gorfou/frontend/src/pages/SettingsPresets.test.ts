/**
 * Tests of the Settings → Presets section: the list of presets with their sidebar settings, the
 * reordering buttons and the empty state. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { collectionGet, collectionPut } from '../commands'
import { createTemplateApp } from '../app'
import { defaultsOf } from '../list/listState'

vi.mock('../commands', () => ({
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn(),
  listElements: vi.fn(async () => [])
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(collectionGet).mockReset()
  vi.mocked(collectionPut).mockReset()
})

/**
 * Mounts the application on the presets settings, with saved presets.
 *
 * @param names - the saved presets' names, in order.
 * @returns the element holding the application.
 * @example
 * const root = await mountWith(['One', 'Two'])
 */
async function mountWith(names: string[]) {
  vi.mocked(collectionGet).mockResolvedValue({
    items: names.map((name, order) => ({
      id: name.toLowerCase(),
      modified: 1,
      data: { name, state: defaultsOf(null), order }
    })),
    deletions: []
  })
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  await started.session.load()
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.router.push('/settings/presets')
  await flushPromises()
  return root
}

const rows = (root: HTMLElement) =>
  [...root.querySelectorAll('.presets-row .presets-name')].map((n) => n.textContent)
const sidebarLabels = (root: HTMLElement) =>
  [...root.querySelectorAll('.sidebar-group a, [data-group="presets"] a')].map((a) =>
    a.textContent?.trim()
  )

describe('Settings → Presets', () => {
  it('says there is no preset, and links to the List page', async () => {
    const root = await mountWith([])
    expect(root.querySelector('.presets-empty')?.textContent).toContain('No preset saved yet')
    expect(root.querySelector('.presets-empty a')?.getAttribute('href')).toBe('/list')
  })

  it('lists the presets in order, the first without ↑ and the last without ↓', async () => {
    const root = await mountWith(['One', 'Two', 'Three'])
    expect(rows(root)).toEqual(['One', 'Two', 'Three'])
    const move = (label: string) =>
      root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
    expect(move('Move One up').disabled).toBe(true)
    expect(move('Move Three down').disabled).toBe(true)
    expect(move('Move Two up').disabled).toBe(false)
  })

  it('moves a preset and saves at once', async () => {
    const root = await mountWith(['One', 'Two'])
    root.querySelector<HTMLButtonElement>('button[aria-label="Move Two up"]')!.click()
    await flushPromises()
    expect(rows(root)).toEqual(['Two', 'One'])
    expect(collectionPut).toHaveBeenCalledTimes(2)
  })

  it('saves the toggle and the sidebar name', async () => {
    const root = await mountWith(['One'])
    const toggle = root.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    toggle.checked = false
    toggle.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(collectionPut).toHaveBeenLastCalledWith(
      'presets',
      'one',
      expect.objectContaining({ showInSidebar: false })
    )
    const name = root.querySelector<HTMLInputElement>('.presets-sidebar-name')!
    name.value = 'Uno'
    name.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(collectionPut).toHaveBeenLastCalledWith(
      'presets',
      'one',
      expect.objectContaining({ sidebarName: 'Uno', showInSidebar: false })
    )
    expect(sidebarLabels(root)).toEqual([])
  })
})
