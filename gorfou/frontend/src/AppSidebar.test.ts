/**
 * Tests of the sidebar: a link to each page of the list in order, the current one marked, no link
 * to a hidden page, the presets group reserved under List and shown once it has items, and the
 * sidebar beside the page in the application's shell. Exports nothing.
 */
 
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createTemplateApp } from './app'
import { SIDEBAR, useSidebar } from './sidebar'
import type { AppCustomization } from './entries'

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})

/**
 * Mounts the application at an address and waits for its first route.
 *
 * @param customization - what the repository changes.
 * @param path - the address to open.
 * @returns the element holding the application, and its router.
 * @example
 * const { root } = await mountAt({}, '/list')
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

const links = (root: HTMLElement) =>
  [...root.querySelectorAll('nav a[data-page]')].map((link) => link.textContent?.trim())

describe('the sidebar', () => {
  it('links to Home, List, Settings and About, in order, beside the page', async () => {
    const { root } = await mountAt()
    expect(links(root)).toEqual(['Home', 'List', 'Settings', 'About'])
    expect(root.querySelector('nav[aria-label="Main"]')).not.toBeNull()
    expect(root.querySelector('.shell-content main')).not.toBeNull()
  })

  it('marks the current page, and only it', async () => {
    const { root, router } = await mountAt({}, '/list')
    const active = () =>
      [...root.querySelectorAll('nav a.sidebar-active')].map((link) =>
        link.getAttribute('data-page')
      )
    expect(active()).toEqual(['list'])
    await router.push('/settings')
    await flushPromises()
    expect(active()).toEqual(['settings'])
    await router.push('/')
    await flushPromises()
    expect(active()).toEqual(['home'])
  })

  it('follows the list: a page added, replaced or hidden needs no change', async () => {
    const Reports = defineComponent({ name: 'ReportsPage', render: () => h('p', 'Reports') })
    const { root } = await mountAt({
      pages: {
        hide: ['list'],
        replace: { about: { title: 'About us' } },
        add: [{ id: 'reports', title: 'Reports', component: Reports }]
      }
    })
    expect(links(root)).toEqual(['Home', 'Settings', 'About us', 'Reports'])
  })

  it('is still shown, with no link, when every page is hidden', async () => {
    const { root } = await mountAt({ pages: { hide: ['home', 'list', 'settings', 'about'] } })
    expect(root.querySelector('nav')).not.toBeNull()
    expect(links(root)).toEqual([])
  })
})

describe('the presets group', () => {
  /** Mounts a probe that gives the presets group items from a component's setup. */
  async function withPresets(customization: AppCustomization = {}) {
    const result = await mountAt(customization)
    const sidebar = result.app._context.provides[SIDEBAR as symbol] as ReturnType<typeof useSidebar>
    return { ...result, sidebar }
  }

  it('is reserved under List and shows nothing while it is empty', async () => {
    const { root, sidebar } = await withPresets()
    expect(sidebar.groups.map((group) => [group.id, group.pageId])).toEqual([['presets', 'list']])
    expect(root.querySelector('[data-group="presets"]')).toBeNull()
  })

  it('shows the items a later Story plugs in, under List', async () => {
    const { root, sidebar } = await withPresets()
    sidebar.setItems('presets', [{ id: 'recent', label: 'Recent', to: '/list' }])
    await flushPromises()
    const group = root.querySelector('[data-group="presets"]')
    expect(group?.querySelector('h2')?.textContent).toBe('Presets')
    expect(group?.textContent).toContain('Recent')
    expect(group?.closest('li')?.querySelector('a[data-page]')?.getAttribute('data-page')).toBe(
      'list'
    )
  })

  it('is hidden with its page', async () => {
    const { root, sidebar } = await withPresets({ pages: { hide: ['list'] } })
    sidebar.setItems('presets', [{ id: 'recent', label: 'Recent', to: '/list' }])
    await flushPromises()
    expect(root.querySelector('[data-group="presets"]')).toBeNull()
  })

  it('refuses the items of an unknown group', async () => {
    const { sidebar } = await withPresets()
    expect(() => sidebar.setItems('nope', [])).toThrow('Unknown sidebar group "nope".')
  })
})

describe('useSidebar', () => {
  it('fails outside an application created by createTemplateApp', () => {
    expect(() => useSidebar()).toThrow()
  })
})
