/**
 * Tests of the page of a preset. Exports nothing.
 */
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { collectionGet, listElements } from '../commands'
import { LIST_DEFINITION } from '../list/definition'
import { defaultsOf } from '../list/listState'
import { createListSession, LIST_SESSION } from '../list/presets'
import { createSidebar } from '../sidebar'
import ListPage from './ListPage.vue'
import PresetPage from './PresetPage.vue'

vi.mock('../commands', () => ({
  listElements: vi.fn(),
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn()
}))

const definition = {
  structure: { titleLabel: 'Name', attributes: [] },
  searchedFields: ['title']
}

/** Mounts the page on the preset's address, with the saved presets given. */
async function open(id: string, saved: { id: string; name: string }[]) {
  vi.mocked(listElements).mockResolvedValue([])
  vi.mocked(collectionGet).mockResolvedValue({
    items: saved.map((p) => ({
      id: p.id,
      modified: 1,
      data: { name: p.name, state: { ...defaultsOf(null), search: 'kept' } }
    })),
    deletions: []
  })
  const session = createListSession(createSidebar())
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/list', component: ListPage },
      { path: '/list/presets/:id', component: PresetPage }
    ]
  })
  await router.push(`/list/presets/${id}`)
  const wrapper = mount(PresetPage, {
    global: {
      plugins: [router],
      provide: { [LIST_DEFINITION as symbol]: definition, [LIST_SESSION as symbol]: session }
    }
  })
  await session.load()
  await flushPromises()
  return { wrapper, router }
}

describe('PresetPage', () => {
  it('shows the list with the preset once the presets are loaded', async () => {
    const { wrapper, router } = await open('mine', [{ id: 'mine', name: 'Mine' }])
    expect(wrapper.find('.list-preset-name').text()).toBe('Mine')
    expect((wrapper.find('input[type="search"]').element as HTMLInputElement).value).toBe('kept')
    expect(router.currentRoute.value.path).toBe('/list/presets/mine')
  })

  it('leads back to the List page when the preset does not exist', async () => {
    const { router } = await open('gone', [{ id: 'mine', name: 'Mine' }])
    expect(router.currentRoute.value.path).toBe('/list')
  })
})
