/**
 * Tests of the sidebar: a link to each page of the list in order, the current one marked, no link
 * to a hidden page, the presets group reserved under List and shown once it has items, and the
 * sidebar beside the page in the application's shell. Exports nothing.
 */
/* eslint-disable vue/one-component-per-file -- the tests define stand-in pages and icons. */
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

describe('the update tag', () => {
  it('follows About while a newer release is known, and only then', async () => {
    const { root, updates } = await mountAt()
    expect(root.querySelector('[data-test="update-tag"]')).toBeNull()
    updates.latest.value = { version: '2.0.0', notes: '', url: '', date: '' }
    await flushPromises()
    const tag = root.querySelector('[data-test="update-tag"]')
    expect(tag?.textContent?.trim()).toBe('Update')
    expect(tag?.closest('a')?.getAttribute('data-page')).toBe('about')
    expect(root.querySelectorAll('[data-test="update-tag"]')).toHaveLength(1)
  })
})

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
    expect(links(root)).toEqual(['Home', 'Reports', 'Settings', 'About us'])
  })

  it('is still shown, with no link, when every page is hidden', async () => {
    const { root } = await mountAt({ pages: { hide: ['home', 'list', 'settings', 'about'] } })
    expect(root.querySelector('nav')).not.toBeNull()
    expect(links(root)).toEqual([])
  })
})

describe('the collapsible sidebar', () => {
  it('is collapsed by default, with an icon on each entry and the labels kept for readers', async () => {
    const { root } = await mountAt()
    const nav = root.querySelector('nav')
    expect(nav?.classList.contains('collapsed')).toBe(true)
    const entries = [...root.querySelectorAll('nav a[data-page]')]
    expect(entries).toHaveLength(4)
    for (const entry of entries) {
      expect(entry.querySelector('svg.icon'), entry.getAttribute('data-page') ?? '').not.toBeNull()
      expect(entry.getAttribute('title')).toBe(entry.textContent?.trim())
    }
  })

  it('has no menu button: nothing to click expands it', async () => {
    const { root } = await mountAt()
    expect(root.querySelector('nav button')).toBeNull()
    expect(root.querySelector('nav')?.firstElementChild?.tagName).toBe('UL')
  })

  it('expands while the mouse is over it, and collapses when it leaves', async () => {
    const { root } = await mountAt({}, '/about')
    const nav = root.querySelector('nav') as HTMLElement
    nav.dispatchEvent(new MouseEvent('mouseenter'))
    await flushPromises()
    expect(nav.classList.contains('collapsed')).toBe(false)
    nav.dispatchEvent(new MouseEvent('mouseleave'))
    await flushPromises()
    expect(nav.classList.contains('collapsed')).toBe(true)
  })

  it('also expands while it holds the keyboard focus, until the focus leaves it', async () => {
    const { root } = await mountAt()
    const nav = root.querySelector('nav') as HTMLElement
    const [first, second] = [...nav.querySelectorAll('a')] as HTMLAnchorElement[]
    nav.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await flushPromises()
    expect(nav.classList.contains('collapsed')).toBe(false)
    nav.dispatchEvent(new FocusEvent('focusout', { relatedTarget: second ?? null, bubbles: true }))
    await flushPromises()
    expect(nav.classList.contains('collapsed')).toBe(false)
    nav.dispatchEvent(new FocusEvent('focusout', { relatedTarget: null, bubbles: true }))
    await flushPromises()
    expect(nav.classList.contains('collapsed')).toBe(true)
    expect(first).toBeDefined()
  })

  it('stays collapsed when a page is chosen with no hover', async () => {
    const { root, router } = await mountAt()
    root.querySelector<HTMLAnchorElement>('a[data-page="list"]')?.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('list')
    expect(root.querySelector('nav')?.classList.contains('collapsed')).toBe(true)
  })

  it('fixes Settings and About at the bottom, after the other pages', async () => {
    const Reports = defineComponent({ name: 'ReportsPage', render: () => h('p', 'Reports') })
    const { root } = await mountAt({
      pages: { add: [{ id: 'reports', title: 'Reports', component: Reports }] }
    })
    const lists = [...root.querySelectorAll('nav > ul')]
    const ids = (list: Element) =>
      [...list.querySelectorAll('a[data-page]')].map((a) => a.getAttribute('data-page'))
    expect(lists.map(ids)).toEqual([
      ['home', 'list', 'reports'],
      ['settings', 'about']
    ])
    expect(lists[1]?.classList.contains('sidebar-bottom')).toBe(true)
  })

  it('gives an entry its own icon, and a circle to one without', async () => {
    const Own = defineComponent({ name: 'OwnIcon', render: () => h('svg', { class: 'own' }) })
    const Page = defineComponent({ name: 'AnyPage', render: () => h('p') })
    const { root } = await mountAt({
      pages: {
        add: [
          { id: 'a', title: 'A', component: Page, icon: Own },
          { id: 'b', title: 'B', component: Page }
        ]
      }
    })
    expect(root.querySelector('a[data-page="a"] svg.own')).not.toBeNull()
    expect(root.querySelector('a[data-page="b"] svg.icon')).not.toBeNull()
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
    root.querySelector('nav')?.dispatchEvent(new MouseEvent('mouseenter'))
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
