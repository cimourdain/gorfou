/**
 * Tests of the List page's state and its reflection in the address. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { stateFromQuery, stateToQuery, useListState, type ListState } from './listState'

describe('stateFromQuery / stateToQuery', () => {
  it('round-trips and leaves out defaults', () => {
    expect(stateFromQuery({})).toEqual({ search: '' })
    expect(stateFromQuery({ q: ['a', 'b'] })).toEqual({ search: 'a' })
    expect(stateToQuery({ search: '' })).toEqual({})
    expect(stateFromQuery(stateToQuery({ search: '^x|y$' }))).toEqual({ search: '^x|y$' })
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
    state.search = 'bar'
    await nextTick()
    await router.isReady()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(router.currentRoute.value.query).toEqual({ q: 'bar' })
    await router.push('/list?q=baz')
    expect(state.search).toBe('baz')
  })
})
