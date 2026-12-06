/**
 * Tests of the application's routes: one per page, the settings redirect, a hidden page without a
 * route, the catch-all to the first page, and the address of each page. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { defineComponent } from 'vue'
import { createAppRouter, pagePath, pageRoutes } from './router'
import { templatePages } from './templateEntries'

const Stand = defineComponent({ name: 'StandPage', render: () => null })
const pages = (...ids: string[]) => ids.map((id) => ({ id, title: id, component: Stand }))

describe('pagePath', () => {
  it('gives the four top-level addresses', () => {
    expect(['home', 'list', 'settings', 'about'].map(pagePath)).toEqual([
      '/',
      '/list',
      '/settings/general',
      '/about'
    ])
  })

  it('gives an added page `/<id>`', () => {
    expect(pagePath('reports')).toBe('/reports')
  })
})

describe('pageRoutes', () => {
  it("makes a route per page of the template's list, named by the page", () => {
    const routes = pageRoutes(templatePages)
    expect(routes.filter((route) => route.name).map((route) => [route.name, route.path])).toEqual([
      ['home', '/'],
      ['list', '/list'],
      ['list-preset', '/list/presets/:id'],
      ['settings', '/settings/general'],
      ['about', '/about']
    ])
  })

  it('redirects /settings to its General sub-page, and the others to the first page', () => {
    const routes = pageRoutes(templatePages)
    expect(routes.find((route) => route.path === '/settings')?.redirect).toBe('/settings/general')
    expect(routes[routes.length - 1]?.redirect).toBe('/')
  })

  it('has no route, and no redirect, for a hidden page or without any page', () => {
    expect(pageRoutes(pages('list')).map((route) => route.path)).toEqual([
      '/list',
      '/list/presets',
      '/list/presets/:id',
      '/:pathMatch(.*)*'
    ])
    expect(pageRoutes([])).toEqual([])
  })
})

describe('createAppRouter', () => {
  it('resolves each address, /settings landing on General and unknown ones on the first page', async () => {
    const router = createAppRouter(templatePages, createMemoryHistory())
    const landing = async (path: string) => {
      await router.push(path)
      return router.currentRoute.value.fullPath
    }
    expect(await landing('/list')).toBe('/list')
    expect(await landing('/settings')).toBe('/settings/general')
    expect(await landing('/about')).toBe('/about')
    expect(await landing('/nowhere')).toBe('/')
  })

  it('leads an unknown address to the first page left when home is hidden', async () => {
    const router = createAppRouter(pages('list', 'about'), createMemoryHistory())
    await router.push('/')
    expect(router.currentRoute.value.fullPath).toBe('/list')
  })
})
