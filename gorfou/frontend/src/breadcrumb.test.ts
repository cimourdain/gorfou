/**
 * Tests of the breadcrumb: its items for the template's addresses, for added, replaced and hidden
 * pages, and for the shell that shows it, where every item but the current page is a link. Exports
 * nothing.
 */
 
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createTemplateApp } from './app'
import { breadcrumbOf } from './breadcrumb'
import type { AppCustomization } from './entries'
import { templatePages } from './templateEntries'

const none = () => undefined

describe('breadcrumbOf', () => {
  it('is Home alone on the home page', () => {
    expect(breadcrumbOf('/', templatePages, none)).toEqual([{ title: 'Home', to: '/' }])
  })

  it('is Home then the page for the other pages', () => {
    expect(breadcrumbOf('/list', templatePages, none)).toEqual([
      { title: 'Home', to: '/' },
      { title: 'List', to: '/list' }
    ])
  })

  it("adds the settings' General sub-page, named by its route", () => {
    const titles = (path: string) => (path === '/settings/general' ? 'General' : undefined)
    expect(breadcrumbOf('/settings/general', templatePages, titles)).toEqual([
      { title: 'Home', to: '/' },
      { title: 'Settings', to: '/settings' },
      { title: 'General', to: '/settings/general' }
    ])
  })

  it('names a sub-page with no title after its address', () => {
    expect(
      breadcrumbOf('/about/dark-mode', templatePages, none).map((crumb) => crumb.title)
    ).toEqual(['Home', 'About', 'Dark mode'])
  })

  it('has no Home when the home page is hidden, and nothing for an unknown address', () => {
    const pages = templatePages.filter((page) => page.id !== 'home')
    expect(breadcrumbOf('/list', pages, none)).toEqual([{ title: 'List', to: '/list' }])
    expect(breadcrumbOf('/nowhere', templatePages, none)).toEqual([])
  })
})

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})

/**
 * Mounts the application at an address and waits for its route.
 *
 * @param customization - what the repository changes.
 * @param path - the address to open.
 * @returns the element holding the application.
 * @example
 * const root = await mountAt({}, '/list')
 */
async function mountAt(customization: AppCustomization = {}, path = '/') {
  const started = createTemplateApp(customization, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.router.push(path)
  await flushPromises()
  return { root, ...started }
}

const items = (root: HTMLElement) =>
  [...root.querySelectorAll('nav[aria-label="Breadcrumb"] li')].map((item) => ({
    text: item.textContent?.trim(),
    link: item.querySelector('a')?.getAttribute('href') ?? null,
    current: item.querySelector('[aria-current="page"]') !== null
  }))

describe('the breadcrumb of the application', () => {
  it('is on every page, each item a link but the current page', async () => {
    const { root, router } = await mountAt()
    expect(items(root)).toEqual([{ text: 'Home', link: null, current: true }])
    for (const path of ['/list', '/about']) {
      await router.push(path)
      await flushPromises()
      const crumbs = items(root)
      expect(crumbs).toHaveLength(2)
      expect(crumbs[0]).toEqual({ text: 'Home', link: '/', current: false })
      expect(crumbs[1]?.link).toBeNull()
      expect(crumbs[1]?.current).toBe(true)
    }
  })

  it('shows Home / Settings / General on the settings, the first two being links', async () => {
    const { root } = await mountAt({}, '/settings')
    expect(items(root)).toEqual([
      { text: 'Home', link: '/', current: false },
      { text: 'Settings', link: '/settings', current: false },
      { text: 'General', link: null, current: true }
    ])
  })

  it('follows an added page, and leads back to the pages above it', async () => {
    const Reports = defineComponent({ name: 'ReportsPage', render: () => h('p', 'Reports') })
    const { root, router } = await mountAt(
      { pages: { add: [{ id: 'reports', title: 'Monthly reports', component: Reports }] } },
      '/reports'
    )
    expect(items(root).map((crumb) => crumb.text)).toEqual(['Home', 'Monthly reports'])
    root.querySelector<HTMLAnchorElement>('nav[aria-label="Breadcrumb"] a')?.click()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    expect(items(root)).toEqual([{ text: 'Home', link: null, current: true }])
  })

  it('is not shown when every page is hidden', async () => {
    const { root } = await mountAt({ pages: { hide: ['home', 'list', 'settings', 'about'] } })
    expect(root.querySelector('nav[aria-label="Breadcrumb"]')).toBeNull()
  })
})
