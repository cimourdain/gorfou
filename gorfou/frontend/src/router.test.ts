/**
 * Tests of the application's routes: one per page, the settings redirect, a hidden page without a
 * route, the catch-all to the first page, and the address of each page. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { defineComponent } from 'vue'
import { createAppRouter, pagePath, pageRoutes } from './router'
import { templatePages, templateSettingsSections } from './templateEntries'

const Stand = defineComponent({ name: 'StandPage', render: () => null })
const pages = (...ids: string[]) => ids.map((id) => ({ id, title: id, component: Stand }))

describe('pagePath', () => {
  it('gives the four top-level addresses', () => {
    expect(['home', 'list', 'settings', 'about'].map(pagePath)).toEqual([
      '/',
      '/list',
      '/settings',
      '/about'
    ])
  })

  it('gives an added page `/<id>`', () => {
    expect(pagePath('reports')).toBe('/reports')
  })
})

describe('pageRoutes', () => {
  it("makes a route per page of the template's list, named by the page", () => {
    const routes = pageRoutes(templatePages, templateSettingsSections)
    expect(routes.filter((route) => route.name).map((route) => [route.name, route.path])).toEqual([
      ['home', '/'],
      ['list', '/list'],
      ['list-preset', '/list/presets/:id'],
      ['settings', '/settings'],
      ['about', '/about']
    ])
  })

  it('nests a route per settings section, and redirects /settings to the first', () => {
    const routes = pageRoutes(templatePages, templateSettingsSections)
    const settings = routes.find((route) => route.path === '/settings')
    expect(settings?.redirect).toBe('/settings/general')
    expect(settings?.children?.map((child) => child.path)).toEqual([
      ...templateSettingsSections.map((section) => section.id),
      // The subpage of each background task.
      'background-tasks/:key'
    ])
    const without = templateSettingsSections.filter((s) => s.id !== 'background-tasks')
    expect(
      pageRoutes(templatePages, without)
        .find((route) => route.path === '/settings')
        ?.children?.some((child) => child.path.includes(':key'))
    ).toBe(false)
    expect(settings?.children?.[0]?.meta).toEqual({ title: 'General' })
    expect(pageRoutes(templatePages).find((r) => r.path === '/settings')?.redirect).toBeUndefined()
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
    const router = createAppRouter(templatePages, templateSettingsSections, createMemoryHistory())
    const landing = async (path: string) => {
      await router.push(path)
      return router.currentRoute.value.fullPath
    }
    expect(await landing('/list')).toBe('/list')
    expect(await landing('/settings')).toBe('/settings/general')
    expect(await landing('/settings/logs')).toBe('/settings/logs')
    expect(await landing('/about')).toBe('/about')
    expect(await landing('/nowhere')).toBe('/')
  })

  it('leads an unknown address to the first page left when home is hidden', async () => {
    const router = createAppRouter(pages('list', 'about'), [], createMemoryHistory())
    await router.push('/')
    expect(router.currentRoute.value.fullPath).toBe('/list')
  })
})
