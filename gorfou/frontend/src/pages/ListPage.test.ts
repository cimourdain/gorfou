/**
 * Tests of the template's List page with two unrelated definitions. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { listElements } from '../commands'
import { LIST_DEFINITION, type ListDefinition, type ListElement } from '../list/definition'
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
  structure: { titleLabel: 'Star', attributes: [{ key: 'mag', label: 'Magnitude', type: 'number' }] },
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
    global: { plugins: [router], provide: definition ? { [LIST_DEFINITION as symbol]: definition } : {} }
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
    expect(wrapper.findAll('.list-row')).toHaveLength(1)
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
    expect(wrapper.findAll('.list-row')).toHaveLength(1)
    expect(wrapper.text()).toContain('Emma')

    await wrapper.find('input').setValue('austen')
    expect(wrapper.findAll('.list-row')).toHaveLength(1)
    await wrapper.find('input').setValue('zzz')
    expect(wrapper.text()).toContain('No match')
    await wrapper.find('input').setValue('(')
    expect(wrapper.findAll('.list-row')).toHaveLength(0)
    expect(wrapper.find('[role="alert"]').text()).toContain('Invalid regular expression')
  })

  it('is empty without a definition and never calls the backend', async () => {
    const wrapper = await mountPage(null)
    await flushPromises()
    expect(wrapper.find('input').exists()).toBe(false)
    expect(listElements).not.toHaveBeenCalled()
  })
})
