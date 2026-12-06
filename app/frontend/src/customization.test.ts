/**
 * Tests of the application's customization: the template can apply it, and the application it
 * starts shows the starter screen as its home page. Exports nothing.
 */
import { describe, it, expect } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createTemplateApp } from '@template/frontend'
import { customization } from './customization'
import AboutPage from './pages/AboutPage.vue'
import StarterPage from './pages/StarterPage.vue'

describe('customization', () => {
  it('names only identifiers the template knows', () => {
    expect(() => createTemplateApp(customization)).not.toThrow()
  })

  it('declares the menu of Home, List, Settings and About', () => {
    const { menu } = createTemplateApp(customization)
    expect(menu.top.map((page) => page.id)).toEqual(['home', 'list'])
    expect(menu.bottom.map((page) => page.id)).toEqual(['settings', 'about'])
  })

  it('shows the starter screen as the home page, the first one', () => {
    const [first] = createTemplateApp(customization).pages
    expect(first?.id).toBe('home')
    expect(first?.component).toBe(StarterPage)
  })

  it("replaces the template's about page with the application's", () => {
    const about = createTemplateApp(customization).pages.find((page) => page.id === 'about')
    expect(about?.component).toBe(AboutPage)
  })

  it('is shown when the application is mounted', async () => {
    const root = document.createElement('div')
    const { app, router } = createTemplateApp(customization, createMemoryHistory())
    app.mount(root)
    await router.isReady()
    await flushPromises()
    expect(root.querySelector('h1')?.textContent).toBe('Welcome to Tauri + Vue')
    // Inside the shell, beside the sidebar and under the breadcrumb.
    expect(root.querySelector('.shell-content h1')).not.toBeNull()
    expect(root.querySelector('nav[aria-label="Main"]')).not.toBeNull()
    app.unmount()
  })
})
