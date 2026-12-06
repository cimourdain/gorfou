/**
 * Tests of the template's List page with two unrelated definitions. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { listElements } from '../commands'
import {
  LIST_DEFINITION,
  type ElementAction,
  type ListDefinition,
  type ListElement
} from '../list/definition'
import ListPage from './ListPage.vue'

vi.mock('../commands', () => ({ listElements: vi.fn() }))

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
    expect(wrapper.find('summary.list-filter-active').exists()).toBe(false)
    expect(titles()).toHaveLength(3)

    const chip = (name: string) =>
      wrapper.findAll('.list-chip').find((c) => c.text().includes(name))!
    await chip('Austen').trigger('click') // include
    expect(titles()).toEqual(['Emma'])
    expect(wrapper.find('summary.list-filter-active').exists()).toBe(true)
    await chip('Austen').trigger('click') // exclude
    expect(titles()).toEqual(['Dune', 'Ulysses'])
    await chip('Austen').trigger('click') // unset
    expect(titles()).toHaveLength(3)

    await wrapper.find('input[aria-label="Pages minimum"]').setValue('500')
    await wrapper.find('input[aria-label="Pages maximum"]').setValue('700')
    expect(titles()).toEqual(['Dune'])
    await wrapper.findAll('.list-filter-menu > button').pop()!.trigger('click') // clear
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
})
