/**
 * Tests of the application's start: the template's lists by default, its empty home page shown,
 * the repository's customization applied to what the shell shows, a route for each page, and an
 * unknown identifier stopping the start. Exports nothing.
 */
/* eslint-disable vue/one-component-per-file -- the tests define stand-in pages. */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { AppEntryError } from './entries'
import { createTemplateApp, startApp } from './app'
import { useAppEntries } from './appEntries'
import { templatePages, templateSettingsSections } from './templateEntries'
import HomePage from './pages/HomePage.vue'

// What unmounts the applications a test mounted.
const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
  vi.restoreAllMocks()
})

/**
 * Makes a page showing a heading.
 *
 * @param text - the heading's text.
 * @returns the component.
 * @example
 * page('Reports')
 */
const page = (text: string) => defineComponent({ name: `${text}Page`, render: () => h('h1', text) })

/**
 * Mounts an application on a new element of the document.
 *
 * @param started - the application created by `createTemplateApp`.
 * @returns the element, holding what the application shows once its first route is.
 * @example
 * (await mountOnPage(createTemplateApp())).textContent
 */
async function mountOnPage(started: ReturnType<typeof createTemplateApp>): Promise<HTMLElement> {
  const { app, router } = started
  const root = document.createElement('div')
  document.body.append(root)
  app.mount(root)
  await router.isReady()
  await flushPromises()
  mounted.push(() => {
    app.unmount()
    root.remove()
  })
  return root
}

describe('createTemplateApp', () => {
  it("resolves the template's lists without a customization", () => {
    const { pages, settingsSections } = createTemplateApp()
    expect(pages).toEqual(templatePages)
    expect(settingsSections).toEqual(templateSettingsSections)
  })

  it('has the four top-level pages, in order, the first one being the empty home page', async () => {
    expect(templatePages.map((entry) => entry.id)).toEqual(['home', 'list', 'settings', 'about'])
    expect(templatePages[0]?.component).toBe(HomePage)
    const root = await mountOnPage(createTemplateApp({}, createMemoryHistory()))
    expect(root.querySelector('main')?.childElementCount).toBe(0)
    expect(root.querySelector('.shell-content')?.textContent).toBe('')
  })

  it("shows a repository's page that replaces the home page", async () => {
    const started = createTemplateApp(
      { pages: { replace: { home: { component: page('Mine') } } } },
      createMemoryHistory()
    )
    expect((await mountOnPage(started)).querySelector('h1')?.textContent).toBe('Mine')
  })

  it("opens on the repository's added page when the home page and the others are hidden", async () => {
    const started = createTemplateApp(
      {
        pages: {
          hide: ['home', 'list', 'settings', 'about'],
          add: [{ id: 'reports', title: 'Reports', component: page('Reports') }]
        }
      },
      createMemoryHistory()
    )
    expect(started.pages.map((entry) => entry.id)).toEqual(['reports'])
    expect((await mountOnPage(started)).querySelector('h1')?.textContent).toBe('Reports')
    expect(started.router.currentRoute.value.path).toBe('/reports')
  })

  it('opens on the first page left when the home page is hidden', async () => {
    const started = createTemplateApp({ pages: { hide: ['home'] } }, createMemoryHistory())
    await mountOnPage(started)
    expect(started.router.currentRoute.value.name).toBe('list')
  })

  it('shows nothing when every page is hidden', async () => {
    const started = createTemplateApp(
      { pages: { hide: ['home', 'list', 'settings', 'about'] } },
      createMemoryHistory()
    )
    expect((await mountOnPage(started)).querySelector('main')).toBeNull()
  })

  it("adds the repository's settings sections", () => {
    const section = { id: 'sync', title: 'Sync', component: page('Sync') }
    const { settingsSections } = createTemplateApp({ settingsSections: { add: [section] } })
    expect(settingsSections).toEqual([...templateSettingsSections, section])
  })

  it('gives the resolved lists to its components', async () => {
    const seen: string[] = []
    const Probe = defineComponent({
      name: 'ProbePage',
      setup() {
        seen.push(...useAppEntries().pages.map((entry) => entry.id))
        return () => null
      }
    })
    await mountOnPage(
      createTemplateApp(
        { pages: { replace: { home: { component: Probe } } } },
        createMemoryHistory()
      )
    )
    expect(seen).toEqual(['home', 'list', 'settings', 'about'])
  })

  it('fails clearly on an unknown identifier', () => {
    expect(() => createTemplateApp({ settingsSections: { hide: ['general'] } })).toThrow(
      AppEntryError
    )
    expect(() => createTemplateApp({ pages: { hide: ['hom'] } })).toThrow(
      `Unknown page "hom" in "hide": the template's page identifiers are "home", "list", "settings", "about".`
    )
  })
})

describe('startApp', () => {
  it('mounts the application on the element of the selector', async () => {
    const root = document.createElement('div')
    root.id = 'start-app-test'
    document.body.append(root)
    const { app, router } = startApp(
      { pages: { replace: { home: { component: page('Mine') } } } },
      '#start-app-test'
    )
    mounted.push(() => {
      app.unmount()
      root.remove()
      window.location.hash = ''
    })
    await router.isReady()
    await flushPromises()
    expect(root.querySelector('h1')?.textContent).toBe('Mine')
  })

  it('logs and rethrows a customization it cannot apply', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => startApp({ pages: { replace: { nope: { title: 'x' } } } })).toThrow(AppEntryError)
    expect(error).toHaveBeenCalledOnce()
  })
})

describe('useAppEntries', () => {
  it('fails outside an application created by createTemplateApp', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const Probe = defineComponent({
      name: 'ProbePage',
      setup() {
        useAppEntries()
        return () => null
      }
    })
    expect(() => mount(Probe)).toThrow('useAppEntries() needs an application')
  })
})
