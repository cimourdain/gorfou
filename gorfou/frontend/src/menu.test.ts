/**
 * Tests of the sidebar's menu: its default, the application's declaration read by name, an unknown
 * or repeated page failing clearly, and the sidebar showing what it declares. Exports nothing.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createTemplateApp } from './app'
import { AppEntryError, resolveMenu, type AppCustomization } from './entries'
import { templatePages } from './templateEntries'

const ids = (pages: readonly { id: string }[]) => pages.map((page) => page.id)

describe('resolveMenu', () => {
  it('lists every page by default, Settings and About at the bottom', () => {
    const menu = resolveMenu(templatePages)
    expect(ids(menu.top)).toEqual(['home', 'list'])
    expect(ids(menu.bottom)).toEqual(['settings', 'about'])
  })

  it('reads the declaration by identifier, in its order and groups', () => {
    const menu = resolveMenu(templatePages, { top: ['list', 'home'], bottom: ['about'] })
    expect(ids(menu.top)).toEqual(['list', 'home'])
    expect(ids(menu.bottom)).toEqual(['about'])
  })

  it('leaves out the pages it does not name, with no bottom group when none is declared', () => {
    const menu = resolveMenu(templatePages, { top: ['home'] })
    expect(ids(menu.top)).toEqual(['home'])
    expect(menu.bottom).toEqual([])
  })

  it('fails clearly on an unknown page, naming the ones there are', () => {
    expect(() => resolveMenu(templatePages, { top: ['home', 'hom'] })).toThrow(
      `Unknown page "hom" in the menu's "top": the application's page identifiers are "home", "list", "settings", "about".`
    )
    expect(() => resolveMenu(templatePages, { top: ['home'], bottom: ['nope'] })).toThrow(
      AppEntryError
    )
  })

  it('fails on a page named twice, and on a hidden one', () => {
    expect(() => resolveMenu(templatePages, { top: ['home'], bottom: ['home'] })).toThrow(
      'The page "home" is twice in the menu'
    )
    expect(() => createTemplateApp({ pages: { hide: ['list'] }, menu: { top: ['list'] } })).toThrow(
      'Unknown page "list" in the menu'
    )
  })
})

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})

describe('the sidebar of a menu', () => {
  /** Mounts the application with a customization and returns the sidebar's links by group. */
  async function groupsOf(customization: AppCustomization) {
    const started = createTemplateApp(customization, createMemoryHistory())
    const root = document.createElement('div')
    document.body.append(root)
    started.app.mount(root)
    mounted.push(() => {
      started.app.unmount()
      root.remove()
    })
    await started.router.isReady()
    await flushPromises()
    return [...root.querySelectorAll('nav[aria-label="Main"] > ul')].map((list) =>
      [...list.querySelectorAll('a[data-page]')].map((link) => link.getAttribute('data-page'))
    )
  }

  it('shows what the application declares, in its order and groups', async () => {
    expect(
      await groupsOf({ menu: { top: ['list', 'home'], bottom: ['about', 'settings'] } })
    ).toEqual([
      ['list', 'home'],
      ['about', 'settings']
    ])
  })

  it('shows no entry for a page the menu leaves out, which keeps its route', async () => {
    const started = createTemplateApp({ menu: { top: ['home'] } }, createMemoryHistory())
    expect(started.router.hasRoute('list')).toBe(true)
    expect(await groupsOf({ menu: { top: ['home'] } })).toEqual([['home'], []])
  })
})
