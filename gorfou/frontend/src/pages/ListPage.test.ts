/**
 * Tests of the template's List page with two unrelated definitions. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { collectionGet, collectionPut, collectionRemove, listElements } from '../commands'
import { defaultsOf, type ListState } from '../list/listState'
import { createListSession, LIST_SESSION } from '../list/presets'
import { createSidebar } from '../sidebar'
import { SearchIcon } from '../list/listIcons'
import {
  LIST_DEFINITION,
  type ElementAction,
  type ListDefinition,
  type ListElement
} from '../list/definition'
import ListPage from './ListPage.vue'

vi.mock('../commands', () => ({
  listElements: vi.fn(),
  collectionGet: vi.fn(),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn()
}))

const books: ListDefinition = {
  structure: {
    titleLabel: 'Book',
    attributes: [
      { key: 'author', label: 'Author', type: 'text' },
      { key: 'read', label: 'Read', type: 'boolean' }
    ]
  },
  searchedFields: ['title', 'author']
}
const stars: ListDefinition = {
  structure: {
    titleLabel: 'Star',
    attributes: [{ key: 'mag', label: 'Magnitude', type: 'number' }]
  },
  searchedFields: ['title']
}
const element = (id: string, title: string, values: ListElement['values']): ListElement => ({
  id,
  title,
  values,
  modified: 1
})

/** Opens one of the page's popovers by its button's name. */
async function open(wrapper: ReturnType<typeof mount>, label: string): Promise<void> {
  const trigger = wrapper.find(`button[aria-label="${label}"]`)
  if (trigger.attributes('aria-expanded') !== 'true') await trigger.trigger('click')
}

/** Mounts the page on `/list` with a definition (or none) and the given query. */
async function mountPage(definition: ListDefinition | null, query = '') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/list', component: ListPage }]
  })
  await router.push(`/list${query}`)
  const wrapper = mount(ListPage, {
    global: {
      plugins: [router],
      provide: definition ? { [LIST_DEFINITION as symbol]: definition } : {}
    }
  })
  return wrapper
}

describe('ListPage', () => {
  beforeEach(() => vi.mocked(listElements).mockReset())

  it('shows a loading state, then one row per element labelled from the definition', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Dune', { author: 'Herbert', read: true })
    ])
    const wrapper = await mountPage(books)
    expect(wrapper.text()).toContain('Loading')
    await flushPromises()
    expect(wrapper.findAll('.list-card')).toHaveLength(1)
    expect(wrapper.text()).toContain('Dune')
    expect(wrapper.text()).toContain('Author: Herbert')
    expect(wrapper.text()).toContain('Read: Yes')
  })

  it('works with an unrelated definition', async () => {
    vi.mocked(listElements).mockResolvedValue([element('s', 'Vega', { mag: 0.03 })])
    const wrapper = await mountPage(stars)
    await flushPromises()
    expect(wrapper.text()).toContain('Magnitude: 0.03')
    expect(wrapper.text()).not.toContain('Author')
  })

  it('shows an empty state and a failure', async () => {
    vi.mocked(listElements).mockResolvedValueOnce([])
    let wrapper = await mountPage(books)
    await flushPromises()
    expect(wrapper.text()).toContain('Nothing to show yet')

    vi.mocked(listElements).mockRejectedValueOnce('the database is not available')
    wrapper = await mountPage(books)
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('the database is not available')
  })

  it('narrows the rows live, and flags an invalid expression', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Dune', { author: 'Herbert' }),
      element('2', 'Emma', { author: 'Austen' })
    ])
    const wrapper = await mountPage(books, '?q=^e')
    await flushPromises()
    expect(wrapper.findAll('.list-card')).toHaveLength(1)
    expect(wrapper.text()).toContain('Emma')

    await wrapper.find('input[type="search"]').setValue('austen')
    expect(wrapper.findAll('.list-card')).toHaveLength(1)
    await wrapper.find('input[type="search"]').setValue('zzz')
    expect(wrapper.text()).toContain('No match')
    await wrapper.find('input[type="search"]').setValue('(')
    expect(wrapper.findAll('.list-card')).toHaveLength(0)
    expect(wrapper.find('[role="alert"]').text()).toContain('Invalid regular expression')
  })

  it('is empty without a definition and never calls the backend', async () => {
    const wrapper = await mountPage(null)
    await flushPromises()
    expect(wrapper.find('input[type="search"]').exists()).toBe(false)
    expect(listElements).not.toHaveBeenCalled()
  })

  it('switches between the grid and the table, and honours the shown attributes', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Dune', { author: 'Herbert', read: true })
    ])
    const wrapper = await mountPage(books)
    await flushPromises()
    expect(wrapper.find('.list-grid').exists()).toBe(true)

    await open(wrapper, 'View')
    await wrapper.findAll('[aria-label="Layout"] button')[1].trigger('click')
    expect(wrapper.find('table').exists()).toBe(true)
    expect(wrapper.findAll('th').map((h) => h.text())).toEqual(['Book', 'Author', 'Read'])

    await wrapper.findAll('.list-view-menu input')[0].trigger('change')
    expect(wrapper.findAll('th').map((h) => h.text())).toEqual(['Book', 'Read'])
    await wrapper.findAll('[aria-label="Layout"] button')[0].trigger('click')
    expect(wrapper.text()).not.toContain('Author: Herbert')
    expect(wrapper.text()).toContain('Read: Yes')
  })

  it('offers only the modes and attributes the definition lets', async () => {
    vi.mocked(listElements).mockResolvedValue([element('1', 'Dune', { author: 'H', read: true })])
    const wrapper = await mountPage(
      { ...books, viewModes: ['list'], viewAttributes: ['read'], defaultVisible: [] },
      ''
    )
    await flushPromises()
    await open(wrapper, 'View')
    expect(wrapper.find('[aria-label="Layout"]').exists()).toBe(false)
    expect(wrapper.find('table').exists()).toBe(true)
    expect(wrapper.findAll('.list-view-menu input')).toHaveLength(1)
    expect(wrapper.findAll('th').map((h) => h.text())).toEqual(['Book'])
  })

  it('restores the layout and attributes from the address', async () => {
    vi.mocked(listElements).mockResolvedValue([element('1', 'Dune', { author: 'H', read: true })])
    const wrapper = await mountPage(books, '?view=list&attrs=read')
    await flushPromises()
    expect(wrapper.findAll('th').map((h) => h.text())).toEqual(['Book', 'Read'])
  })

  it('sorts by the default order and lets the Sort menu change it', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Beta', { mag: 2 }),
      element('2', 'Alpha', { mag: 9 }),
      element('3', 'Gamma', { mag: 5 })
    ])
    const wrapper = await mountPage(stars)
    await flushPromises()
    const titles = () => wrapper.findAll('.list-card strong').map((t) => t.text())
    expect(titles()).toEqual(['Alpha', 'Beta', 'Gamma'])

    await open(wrapper, 'Sort')
    const rows = () => wrapper.findAll('.list-sort-row')
    await rows()[1].find('input').trigger('change') // use Magnitude, after the title
    await rows()[1].findAll('button')[0].trigger('click') // descending
    expect(titles()).toEqual(['Alpha', 'Beta', 'Gamma']) // the title still decides
    await rows()[0].find('input').trigger('change') // stop using the title
    expect(titles()).toEqual(['Alpha', 'Gamma', 'Beta'])
    expect(rows()[0].text()).toContain('High to low')
  })

  it('moves a criterion earlier in the order', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Beta', { mag: 2 }),
      element('2', 'Alpha', { mag: 9 })
    ])
    const wrapper = await mountPage(stars, '?sort=title:asc,mag:asc')
    await flushPromises()
    const titles = () => wrapper.findAll('.list-card strong').map((t) => t.text())
    expect(titles()).toEqual(['Alpha', 'Beta'])
    await open(wrapper, 'Sort')
    await wrapper.findAll('.list-sort-row')[1].findAll('button')[1].trigger('click') // earlier
    expect(titles()).toEqual(['Beta', 'Alpha'])
  })

  it('filters with the popover: tri-state chips, ranges, and the active state', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Dune', { author: 'Herbert', pages: 600 }),
      element('2', 'Emma', { author: 'Austen', pages: 400 }),
      element('3', 'Ulysses', { author: 'Joyce', pages: 900 })
    ])
    const wrapper = await mountPage({
      structure: {
        titleLabel: 'Book',
        attributes: [
          { key: 'author', label: 'Author', type: 'text' },
          { key: 'pages', label: 'Pages', type: 'number' }
        ]
      },
      searchedFields: ['title'],
      filters: ['author', 'pages']
    })
    await flushPromises()
    const titles = () => wrapper.findAll('.list-card strong').map((t) => t.text())
    expect(wrapper.find('.popover-menu-trigger--active').exists()).toBe(false)
    await open(wrapper, 'Filter')
    for (const toggle of wrapper.findAll('.filter-group-toggle')) await toggle.trigger('click')
    expect(titles()).toHaveLength(3)

    const chip = (name: string) =>
      wrapper.findAll('.list-chip').find((c) => c.text().includes(name))!
    await chip('Austen').trigger('click') // include
    expect(titles()).toEqual(['Emma'])
    expect(wrapper.find('.popover-menu-trigger--active').exists()).toBe(true)
    await chip('Austen').trigger('click') // exclude
    expect(titles()).toEqual(['Dune', 'Ulysses'])
    await chip('Austen').trigger('click') // unset
    expect(titles()).toHaveLength(3)

    await wrapper.find('input[aria-label="Pages minimum"]').setValue('500')
    await wrapper.find('input[aria-label="Pages maximum"]').setValue('700')
    expect(titles()).toEqual(['Dune'])
    await wrapper.find('.list-clear-filters').trigger('click') // clear
    expect(titles()).toHaveLength(3)
  })

  it('offers no filter without declared filters', async () => {
    vi.mocked(listElements).mockResolvedValue([element('1', 'Dune', { author: 'H' })])
    const wrapper = await mountPage(books)
    await flushPromises()
    expect(wrapper.find('.list-filter-menu').exists()).toBe(false)
  })

  describe('selection and actions', () => {
    const rows = [
      element('1', 'Dune', { author: 'Herbert' }),
      element('2', 'Emma', { author: 'Austen' }),
      element('3', 'Ulysses', { author: 'Joyce' })
    ]
    const withActions = (run: ElementAction['run']): ListDefinition => ({
      ...books,
      filters: ['author'],
      actions: [{ key: 'tag', label: 'Tag them', run }]
    })

    it('offers no selection without actions', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(books)
      await flushPromises()
      expect(wrapper.find('.list-actions').exists()).toBe(false)
      expect(wrapper.find('.list-card input[type="checkbox"]').exists()).toBe(false)
    })

    it('selects, counts, unselects all, and shows a mixed header in the table', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(
        withActions(async () => ({})),
        '?view=list'
      )
      await flushPromises()
      expect(wrapper.find('.list-run').exists()).toBe(false)
      const boxes = () => wrapper.findAll('tbody input[type="checkbox"]')
      await boxes()[0].trigger('change')
      expect(wrapper.text()).toContain('1 selected')
      const header = wrapper.find('thead input').element as HTMLInputElement
      expect(header.indeterminate).toBe(true)
      expect(wrapper.find('.list-select-all').text()).toBe('Unselect all')
      await wrapper.find('.list-select-all').trigger('click')
      expect(wrapper.find('.list-selected-count').exists()).toBe(false)
      await wrapper.find('thead input').trigger('change')
      expect(wrapper.text()).toContain('3 selected')
      expect((wrapper.find('thead input').element as HTMLInputElement).checked).toBe(true)
    })

    it('drops an element a filter hides, and clears the selection when the layout changes', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(withActions(async () => ({})))
      await flushPromises()
      await wrapper.find('.list-select-all').trigger('click')
      expect(wrapper.text()).toContain('3 selected')
      await wrapper.find('input[type="search"]').setValue('^d')
      expect(wrapper.text()).toContain('1 selected')
      await wrapper.find('input[type="search"]').setValue('')
      expect(wrapper.text()).toContain('1 selected')
      await open(wrapper, 'View')
      await wrapper.findAll('[aria-label="Layout"] button')[1].trigger('click')
      expect(wrapper.find('.list-selected-count').exists()).toBe(false)
    })

    it('runs the action on the selection and reports what it skipped or failed on', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const run = vi
        .fn<ElementAction['run']>()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          skipped: [{ id: '1', reason: 'already tagged' }],
          failed: [{ id: '2', reason: 'locked' }]
        })
        .mockRejectedValueOnce('the service is down')
      const wrapper = await mountPage(withActions(run))
      await flushPromises()
      await wrapper.findAll('.list-card input[type="checkbox"]')[0].trigger('change')
      await wrapper.findAll('.list-card input[type="checkbox"]')[1].trigger('change')
      await wrapper.find('.list-run').trigger('click')
      await flushPromises()
      expect(run.mock.calls[0][0].map((x) => x.id)).toEqual(['1', '2'])
      expect(wrapper.find('.list-report').text()).toContain('Tag them: done.')
      await wrapper.find('.list-run').trigger('click')
      await flushPromises()
      expect(wrapper.find('.list-report').text()).toContain('skipped 1: 1 (already tagged)')
      expect(wrapper.find('.list-report').text()).toContain('failed on 1: 2 (locked)')
      await wrapper.find('.list-run').trigger('click')
      await flushPromises()
      expect(wrapper.find('.list-report').text()).toContain('failed: the service is down')
    })
  })

  describe('presets', () => {
    const rows = [
      element('1', 'Dune', { author: 'Herbert' }),
      element('2', 'Emma', { author: 'Austen' })
    ]

    /** Mounts the page on a session, with the commands of the presets mocked. */
    async function mountWithSession(presetId?: string, query = '', first?: ListState) {
      vi.mocked(listElements).mockResolvedValue(rows)
      vi.mocked(collectionGet).mockResolvedValue({ items: [], deletions: [] })
      const sidebar = createSidebar()
      const session = createListSession(sidebar)
      if (first) session.memory.list = first
      await session.load()
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [
          { path: '/list', component: ListPage },
          { path: '/list/presets/:id', component: ListPage }
        ]
      })
      await router.push(`/list${query}`)
      const mountIt = (id?: string) =>
        mount(ListPage, {
          props: id ? { presetId: id } : {},
          global: {
            plugins: [router],
            provide: { [LIST_DEFINITION as symbol]: books, [LIST_SESSION as symbol]: session }
          }
        })
      const wrapper = mountIt(presetId)
      await flushPromises()
      return { wrapper, session, sidebar, router, mountIt }
    }

    it('saves the state as a preset, replacing one of the same name, and lists it', async () => {
      const { wrapper, session, sidebar } = await mountWithSession()
      await wrapper.find('input[type="search"]').setValue('^e')
      await open(wrapper, 'Save preset')
      await wrapper.find('.list-preset-form input').setValue('Only E')
      await wrapper.find('.list-preset-form').trigger('submit')
      await flushPromises()
      expect(collectionPut).toHaveBeenCalledWith('presets', 'only-e', {
        name: 'Only E',
        state: expect.objectContaining({ search: '^e' }),
        showInSidebar: true,
        order: 0
      })
      expect(sidebar.items.value.presets).toEqual([
        { id: 'only-e', label: 'Only E', to: '/list/presets/only-e' }
      ])
      await wrapper.find('input[type="search"]').setValue('^d')
      await open(wrapper, 'Save preset')
      await wrapper.find('.list-preset-form input').setValue('only e')
      await wrapper.find('.list-preset-form').trigger('submit')
      await flushPromises()
      expect(session.presets.value).toHaveLength(1)
      expect(session.presets.value[0].state.search).toBe('^d')
    })

    it("opens a preset's page with its state, and leaves the List page's own state alone", async () => {
      const { wrapper, session, router, mountIt } = await mountWithSession()
      await wrapper.find('input[type="search"]').setValue('^e')
      await flushPromises()
      await session.save('Mine', { ...defaultsOf(books), search: 'austen' })
      const own = JSON.stringify(session.memory.list)
      wrapper.unmount()

      await router.push('/list/presets/mine')
      const visit = mountIt('mine')
      await flushPromises()
      expect((visit.find('input[type="search"]').element as HTMLInputElement).value).toBe('austen')
      expect(visit.find('.list-preset-name').text()).toBe('Mine')
      await visit.find('input[type="search"]').setValue('changed')
      expect(JSON.stringify(session.memory.list)).toBe(own)
      expect(session.presets.value[0].state.search).toBe('austen')
      visit.unmount()

      await router.push('/list')
      const back = mountIt()
      await flushPromises()
      expect((back.find('input[type="search"]').element as HTMLInputElement).value).toBe('^e')
    })

    it('updates and deletes a preset on its own page only, after a confirmation', async () => {
      const { wrapper, session, router, mountIt } = await mountWithSession()
      expect(wrapper.find('.list-update-preset').exists()).toBe(false)
      await session.save('Mine', defaultsOf(books))
      const visit = mountIt('mine')
      await flushPromises()
      expect(visit.find('.list-save-preset').exists()).toBe(false)
      expect(visit.find('.list-reset').exists()).toBe(false)

      await visit.find('input[type="search"]').setValue('zzz')
      await visit.find('.list-update-preset').trigger('click')
      await flushPromises()
      expect(session.presets.value[0].state.search).toBe('zzz')

      await open(visit, 'Delete preset')
      expect(collectionRemove).not.toHaveBeenCalled()
      expect(visit.find('[role="dialog"][aria-label="Delete preset"]').exists()).toBe(true)
      await visit.find('.list-confirm-delete').trigger('click')
      await flushPromises()
      expect(collectionRemove).toHaveBeenCalledWith('presets', 'mine')
      expect(session.presets.value).toEqual([])
      expect(router.currentRoute.value.path).toBe('/list')
    })

    it('resets the page to the defaults', async () => {
      const { wrapper } = await mountWithSession()
      await wrapper.find('input[type="search"]').setValue('^e')
      await open(wrapper, 'View')
      await wrapper.findAll('[aria-label="Layout"] button')[1].trigger('click')
      expect(wrapper.find('table').exists()).toBe(true)
      await wrapper.find('.list-reset').trigger('click')
      expect((wrapper.find('input[type="search"]').element as HTMLInputElement).value).toBe('')
      expect(wrapper.find('.list-grid').exists()).toBe(true)
    })

    it('reports a save that fails', async () => {
      const { wrapper } = await mountWithSession()
      vi.mocked(collectionPut).mockRejectedValueOnce('the data folder is not available')
      await open(wrapper, 'Save preset')
      await wrapper.find('.list-preset-form input').setValue('X')
      await wrapper.find('.list-preset-form').trigger('submit')
      await flushPromises()
      expect(wrapper.find('[role="alert"]').text()).toContain('the data folder is not available')
    })
  })

  it('shows the attributes the definition makes tags as tags, and none for a null tag', async () => {
    vi.mocked(listElements).mockResolvedValue([
      element('1', 'Dune', { author: 'Herbert', read: true, pages: 600 }),
      element('2', 'Emma', { author: 'Austen', read: false, pages: 400 })
    ])
    const definition: ListDefinition = {
      structure: {
        titleLabel: 'Book',
        attributes: [
          { key: 'author', label: 'Author', type: 'text' },
          { key: 'read', label: 'Read', type: 'boolean' },
          { key: 'pages', label: 'Pages', type: 'number' }
        ]
      },
      searchedFields: ['title'],
      tags: {
        read: (value) => (value === true ? 'read' : null),
        pages: (value) => `${value}p`
      }
    }
    const wrapper = await mountPage(definition)
    await flushPromises()
    const cards = wrapper.findAll('.list-card')
    expect(cards[0].findAll('.list-tag').map((t) => t.text())).toEqual(['read', '600p'])
    expect(cards[1].findAll('.list-tag').map((t) => t.text())).toEqual(['400p'])
    expect(cards[0].text()).toContain('Author: Herbert')
    expect(cards[0].text()).not.toContain('Read:')

    await open(wrapper, 'View')
    await wrapper.findAll('[aria-label="Layout"] button')[1].trigger('click')
    const rows = wrapper.findAll('.list-row')
    expect(rows[0].findAll('.list-tag').map((t) => t.text())).toEqual(['read', '600p'])
    expect(rows[1].findAll('.list-tag').map((t) => t.text())).toEqual(['400p'])
  })

  describe('search modes', () => {
    const rows = [
      element('1', 'Dune', { author: 'Herbert' }),
      element('2', 'Emma', { author: 'Austen' }),
      element('3', 'Herbert at home', { author: 'Nobody' })
    ]
    const withModes: ListDefinition = {
      ...books,
      searchedFields: ['title'],
      searchModes: [{ key: 'author', label: 'Author', icon: SearchIcon, fields: ['author'] }]
    }
    const titles = (w: ReturnType<typeof mount>) =>
      w.findAll('.list-card-title').map((t) => t.text())

    it('shows no mode button when the application adds no mode', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage({ ...books, searchedFields: ['title'] })
      await flushPromises()
      expect(wrapper.find('.list-search-mode').exists()).toBe(false)
    })

    it('searches the title by default, and the other fields once the mode is switched', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(withModes)
      await flushPromises()
      await wrapper.find('input[type="search"]').setValue('herbert')
      expect(titles(wrapper)).toEqual(['Herbert at home'])
      await wrapper.find('.list-search-mode').trigger('click')
      await flushPromises()
      expect(wrapper.find('.list-search-mode').attributes('aria-label')).toBe('Search mode: Author')
      expect(titles(wrapper)).toEqual(['Dune'])
      await wrapper.find('.list-search-mode').trigger('click') // wraps around
      await flushPromises()
      expect(titles(wrapper)).toEqual(['Herbert at home'])
    })

    it('starts in the mode of the address', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(withModes, '?mode=author&q=austen')
      await flushPromises()
      expect(titles(wrapper)).toEqual(['Emma'])
    })
  })

  describe('pictures and item actions', () => {
    const gallery: ListDefinition = {
      structure: {
        titleLabel: 'Book',
        attributes: [
          { key: 'author', label: 'Author', type: 'text' },
          { key: 'covers', label: 'Covers', type: 'images' }
        ]
      },
      searchedFields: ['title'],
      itemActions: [
        { key: 'open', label: 'Open', run: vi.fn(async () => ({})) },
        {
          key: 'archive',
          label: 'Archive',
          run: async (elements) => ({
            skipped: [{ id: elements[0].id, reason: 'already archived' }]
          })
        }
      ]
    }
    const rows = [
      element('1', 'Dune', { author: 'H', covers: ['a.png'] }),
      element('2', 'Emma', { author: 'A', covers: ['b.png', 'c.png', 'd.png'] }),
      element('3', 'Ulysses', { author: 'J' })
    ]

    it('shows one picture alone, several with previous and next buttons, and none without', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(gallery)
      await flushPromises()
      const cards = wrapper.findAll('.list-card')
      expect(cards[0].find('img').attributes('src')).toBe('a.png')
      expect(cards[0].find('[aria-label="Next image"]').exists()).toBe(false)
      expect(cards[2].find('img').exists()).toBe(false)
      expect(cards[2].find('.carousel').exists()).toBe(false) // nothing rendered
      expect(cards[2].find('.carousel-initials').exists()).toBe(false)

      const emma = cards[1]
      expect(emma.find('img').attributes('src')).toBe('b.png')
      expect(emma.text()).toContain('1/3')
      await emma.find('[aria-label="Next image"]').trigger('click')
      expect(emma.find('img').attributes('src')).toBe('c.png')
      await emma.find('[aria-label="Previous image"]').trigger('click')
      await emma.find('[aria-label="Previous image"]').trigger('click')
      expect(emma.find('img').attributes('src')).toBe('d.png') // wraps around
      expect(emma.text()).toContain('3/3')
      expect(wrapper.text()).not.toContain('Covers:')
    })

    it('replaces a picture that cannot be loaded with the title initials', async () => {
      vi.mocked(listElements).mockResolvedValue([rows[0]])
      const wrapper = await mountPage(gallery)
      await flushPromises()
      await wrapper.find('.list-card img').trigger('error')
      expect(wrapper.find('.list-card img').exists()).toBe(false)
      expect(wrapper.find('.carousel-initials').text()).toBe('D')
    })

    it('shows the first picture in the table', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(gallery, '?view=list')
      await flushPromises()
      expect(wrapper.findAll('tbody img').map((i) => i.attributes('src'))).toEqual([
        'a.png',
        'b.png'
      ])
      expect(wrapper.findAll('th').map((h) => h.text())).toContain('Actions')
      expect(wrapper.find('tbody .carousel').exists()).toBe(false) // static: no carousel
      expect(wrapper.find('tbody [aria-label="Next image"]').exists()).toBe(false)
      expect(wrapper.findAll('tbody tr')[2].find('img').exists()).toBe(false)
    })

    it('offers the pictures in the View menu and hides them when unticked', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(gallery)
      await flushPromises()
      await open(wrapper, 'View')
      const options = wrapper.findAll('.field-option')
      expect(options.map((f) => f.text())).toEqual(['Author', 'Covers'])
      expect(wrapper.findAll('.list-card img').length).toBe(2)
      // Imageless cards keep the cover's room, so the titles line up.
      expect(wrapper.findAll('.list-card')[2].find('.list-card-nocover').exists()).toBe(true)
      await options[1].find('input').setValue(false)
      expect(wrapper.find('.list-card img').exists()).toBe(false)
      expect(wrapper.find('.list-card-nocover').exists()).toBe(false)
    })

    it('puts the checkbox above the title, not over it, when the pictures are hidden', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const selectable: ListDefinition = {
        ...gallery,
        actions: [{ key: 'log', label: 'Log', run: async () => ({}) }]
      }
      const wrapper = await mountPage(selectable)
      await flushPromises()
      expect(wrapper.find('.list-card > input').classes()).not.toContain('list-card-check--flow')
      await open(wrapper, 'View')
      await wrapper.findAll('.field-option')[1].find('input').setValue(false)
      expect(wrapper.find('.list-card > input').classes()).toContain('list-card-check--flow')
    })

    it('puts the item actions on each element and reports what they do', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(gallery)
      await flushPromises()
      const card = wrapper.findAll('.list-card')[1]
      expect(card.findAll('.list-item-action').map((b) => b.text())).toEqual(['Open', 'Archive'])
      await card.findAll('.list-item-action')[0].trigger('click')
      await flushPromises()
      expect(gallery.itemActions?.[0].run).toHaveBeenCalledWith([rows[1]])
      expect(wrapper.find('.list-report').text()).toContain('Open: done.')
      await card.findAll('.list-item-action')[1].trigger('click')
      await flushPromises()
      expect(wrapper.find('.list-report').text()).toContain('skipped 1: 2 (already archived)')
    })

    it('puts the item actions in the last column of the table', async () => {
      vi.mocked(listElements).mockResolvedValue(rows)
      const wrapper = await mountPage(gallery, '?view=list')
      await flushPromises()
      expect(wrapper.findAll('tbody tr')[0].findAll('.list-item-action')).toHaveLength(2)
    })
  })
})
