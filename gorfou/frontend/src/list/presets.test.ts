/**
 * Tests of the presets' session. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { collectionGet, collectionPut, collectionRemove } from '../commands'
import { createSidebar } from '../sidebar'
import { defaultsOf } from './listState'
import { createListSession, presetId } from './presets'

vi.mock('../commands', () => ({
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn()
}))

describe('presetId', () => {
  it('makes a safe identifier from a name', () => {
    expect(presetId('My Filters!')).toBe('my-filters')
    expect(presetId('Été 2026')).toBe('ete-2026')
    expect(presetId('2026')).toBe('preset-2026')
    expect(presetId('???')).toBe('preset')
    expect(presetId('../x')).toBe('x')
  })
})

describe('createListSession', () => {
  beforeEach(() => {
    vi.mocked(collectionGet).mockReset()
    vi.mocked(collectionPut).mockReset()
    vi.mocked(collectionRemove).mockReset()
  })

  it('loads the saved presets into the sidebar, skipping malformed items', async () => {
    const state = defaultsOf(null)
    vi.mocked(collectionGet).mockResolvedValue({
      items: [
        { id: 'a', modified: 1, data: { name: 'A', state } },
        { id: 'b', modified: 1, data: { nope: true } }
      ],
      deletions: []
    })
    const sidebar = createSidebar()
    const session = createListSession(sidebar)
    await session.load()
    expect(session.loaded.value).toBe(true)
    expect(session.presets.value.map((p) => p.id)).toEqual(['a'])
    expect(sidebar.items.value.presets).toEqual([{ id: 'a', label: 'A', to: '/list/presets/a' }])
  })

  it('is loaded, and empty, when the presets cannot be read', async () => {
    vi.mocked(collectionGet).mockRejectedValue('damaged')
    const session = createListSession(createSidebar())
    await session.load()
    expect(session.loaded.value).toBe(true)
    expect(session.presets.value).toEqual([])
  })

  it('saves, replaces by name, updates and removes through the storage', async () => {
    const session = createListSession(createSidebar())
    const state = defaultsOf(null)
    await session.save('One', state)
    await session.save('Two', state)
    await session.save('one', { ...state, search: 'x' })
    expect(session.presets.value.map((p) => [p.id, p.state.search])).toEqual([
      ['one', 'x'],
      ['two', '']
    ])
    await session.update('two', { ...state, search: 'y' })
    expect(collectionPut).toHaveBeenLastCalledWith('presets', 'two', {
      name: 'Two',
      state: expect.objectContaining({ search: 'y' })
    })
    await expect(session.update('zzz', state)).rejects.toThrow('Unknown preset')
    await session.remove('one')
    expect(collectionRemove).toHaveBeenCalledWith('presets', 'one')
    expect(session.presets.value.map((p) => p.id)).toEqual(['two'])
  })

  it('does not share objects with the page', async () => {
    const session = createListSession(createSidebar())
    const state = defaultsOf(null)
    await session.save('One', state)
    state.search = 'changed later'
    expect(session.presets.value[0].state.search).toBe('')
  })
})
