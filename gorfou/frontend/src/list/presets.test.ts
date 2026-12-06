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
      state: expect.objectContaining({ search: 'y' }),
      showInSidebar: true,
      order: 1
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

  describe('the sidebar settings', () => {
    const state = defaultsOf(null)
    const item = (id: string, data: object) => ({
      id,
      modified: 1,
      data: { name: id.toUpperCase(), state, ...data }
    })

    it('lists in the sidebar the shown presets, in their order, under their sidebar name', async () => {
      vi.mocked(collectionGet).mockResolvedValue({
        items: [
          item('a', { order: 2 }),
          item('b', { order: 0, sidebarName: 'Bee' }),
          item('c', { order: 1, showInSidebar: false })
        ],
        deletions: []
      })
      const sidebar = createSidebar()
      const session = createListSession(sidebar)
      await session.load()
      expect(session.presets.value.map((p) => p.id)).toEqual(['b', 'c', 'a'])
      expect(sidebar.items.value.presets.map((i) => i.label)).toEqual(['Bee', 'A'])
    })

    it('treats a preset saved before these settings as shown, in file order', async () => {
      vi.mocked(collectionGet).mockResolvedValue({
        items: [item('x', {}), item('y', {})],
        deletions: []
      })
      const session = createListSession(createSidebar())
      await session.load()
      expect(session.presets.value.map((p) => [p.id, p.showInSidebar, p.order])).toEqual([
        ['x', true, 0],
        ['y', true, 1]
      ])
    })

    it('saves a toggle and a sidebar name at once, and an empty name clears it', async () => {
      vi.mocked(collectionGet).mockResolvedValue({ items: [item('a', {})], deletions: [] })
      const sidebar = createSidebar()
      const session = createListSession(sidebar)
      await session.load()
      await session.configure('a', { sidebarName: ' Short ' })
      expect(collectionPut).toHaveBeenLastCalledWith(
        'presets',
        'a',
        expect.objectContaining({ sidebarName: 'Short', showInSidebar: true })
      )
      expect(sidebar.items.value.presets[0].label).toBe('Short')
      await session.configure('a', { showInSidebar: false, sidebarName: '' })
      expect(sidebar.items.value.presets).toEqual([])
      expect(session.presets.value[0].name).toBe('A')
      await expect(session.configure('zzz', {})).rejects.toThrow('Unknown preset')
    })

    it('moves a preset up or down, saving both, and not past either end', async () => {
      vi.mocked(collectionGet).mockResolvedValue({
        items: [item('a', { order: 0 }), item('b', { order: 1 }), item('c', { order: 2 })],
        deletions: []
      })
      const sidebar = createSidebar()
      const session = createListSession(sidebar)
      await session.load()
      await session.move('c', -1)
      expect(session.presets.value.map((p) => p.id)).toEqual(['a', 'c', 'b'])
      expect(sidebar.items.value.presets.map((i) => i.id)).toEqual(['a', 'c', 'b'])
      expect(collectionPut).toHaveBeenCalledWith(
        'presets',
        'c',
        expect.objectContaining({ order: 1 })
      )
      expect(collectionPut).toHaveBeenCalledWith(
        'presets',
        'b',
        expect.objectContaining({ order: 2 })
      )
      vi.mocked(collectionPut).mockClear()
      await session.move('a', -1)
      await session.move('b', 1)
      expect(collectionPut).not.toHaveBeenCalled()
    })

    it('puts a new preset last and keeps the settings of a replaced one', async () => {
      vi.mocked(collectionGet).mockResolvedValue({
        items: [item('a', { order: 5, sidebarName: 'Aye', showInSidebar: false })],
        deletions: []
      })
      const session = createListSession(createSidebar())
      await session.load()
      await session.save('B', state)
      expect(session.presets.value.map((p) => [p.id, p.order])).toEqual([
        ['a', 5],
        ['b', 6]
      ])
      await session.save('a', state)
      expect(session.presets.value[0]).toMatchObject({ sidebarName: 'Aye', showInSidebar: false })
    })
  })
})
