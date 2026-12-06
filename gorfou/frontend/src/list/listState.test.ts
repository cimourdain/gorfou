/**
 * Tests of the List page's state and its reflection in the address. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { stateFromQuery, stateToQuery, useListState, type ListState } from './listState'

describe('stateFromQuery / stateToQuery', () => {
  const defaults = {
    search: '',
    view: 'grid' as const,
    visible: ['a', 'b'],
    filters: {},
    sort: [{ key: 'title', direction: 'asc' as const }]
  }

  it('round-trips and leaves out defaults', () => {
    expect(stateFromQuery({}, defaults)).toEqual(defaults)
    expect(stateFromQuery({ q: ['a', 'b'] }, defaults).search).toBe('a')
    expect(stateToQuery(defaults, defaults)).toEqual({})
    const state = {
      search: '^x|y$',
      view: 'list' as const,
      visible: ['b'],
      filters: { a: { include: ['x'], exclude: [] }, b: { min: '1', max: '' } },
      sort: [
        { key: 'a', direction: 'desc' as const },
        { key: 'title', direction: 'asc' as const }
      ]
    }
    expect(stateToQuery(state, defaults)).toEqual({
      q: '^x|y$',
      view: 'list',
      attrs: 'b',
      filters: '{"a":{"include":["x"],"exclude":[]},"b":{"min":"1","max":""}}',
      sort: 'a:desc,title:asc'
    })
    expect(stateFromQuery(stateToQuery(state, defaults), defaults)).toEqual(state)
  })

  it('ignores an unknown view and unknown attributes', () => {
    expect(stateFromQuery({ view: 'cube' }, defaults).view).toBe('grid')
    expect(stateFromQuery({ attrs: 'a,zzz' }, defaults, ['a', 'b']).visible).toEqual(['a'])
    expect(stateFromQuery({ attrs: '' }, defaults).visible).toEqual([])
    expect(stateFromQuery({ filters: 'not json' }, defaults).filters).toEqual({})
    expect(
      stateFromQuery(
        {
          filters:
            '{"a":{"include":["x"],"exclude":[]},"zz":{"min":"1","max":""},"b":{"include":[],"exclude":[]}}'
        },
        defaults,
        undefined,
        undefined,
        ['a', 'b']
      ).filters
    ).toEqual({ a: { include: ['x'], exclude: [] } })
    expect(
      stateFromQuery({ sort: 'a:up,zz:asc,b:desc,b:asc,:asc' }, defaults, undefined, ['a', 'b'])
        .sort
    ).toEqual([{ key: 'b', direction: 'desc' }])
  })
})

describe('useListState', () => {
  /** Mounts a component using the state on a route, and returns the state and the router. */
  async function setup(path: string) {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/list', component: { render: () => null } }]
    })
    await router.push(path)
    let state!: ListState
    mount(
      defineComponent({
        setup() {
          state = useListState()
          return () => h('div')
        }
      }),
      { global: { plugins: [router] } }
    )
    return { state, router }
  }

  it('reads the address, writes changes back and follows the route', async () => {
    const { state, router } = await setup('/list?q=foo')
    expect(state.search).toBe('foo')
    expect(state.view).toBe('grid')
    state.search = 'bar'
    await nextTick()
    await router.isReady()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(router.currentRoute.value.query).toEqual({ q: 'bar' })
    await router.push('/list?q=baz')
    expect(state.search).toBe('baz')
  })
})
