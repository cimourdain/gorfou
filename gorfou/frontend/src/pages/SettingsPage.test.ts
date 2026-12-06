/**
 * Tests of the Settings shell: the sub-navigation lists the sections, `/settings` opens the first
 * one shown, each section is a nested route, and an application hides or replaces one. Exports
 * nothing.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { createTemplateApp } from '../app'
import type { AppCustomization } from '../entries'

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})

/**
 * Mounts the application at an address.
 *
 * @param customization - what the repository changes.
 * @param path - the address to open.
 * @returns the element holding the application, and its router.
 * @example
 * const { root } = await mountAt({}, '/settings')
 */
async function mountAt(customization: AppCustomization, path: string) {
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
  return { root, router: started.router }
}

const names = (root: HTMLElement) =>
  [...root.querySelectorAll('.settings-nav a')].map((a) => a.textContent?.trim())

describe('the Settings shell', () => {
  it('lists the eight sections and opens on General', async () => {
    const { root, router } = await mountAt({}, '/settings')
    expect(names(root)).toEqual([
      'General',
      'Presets',
      'Themes',
      'Import/Export',
      'Sync',
      'Notifications',
      'Background Tasks',
      'Logs'
    ])
    expect(router.currentRoute.value.fullPath).toBe('/settings/general')
    expect(root.querySelector('.settings-nav-active')?.textContent?.trim()).toBe('General')
    expect(root.querySelector('.settings-section-title')?.textContent).toBe('General')
  })

  it('shows the section of each address, named in the breadcrumb', async () => {
    const { root } = await mountAt({}, '/settings/themes')
    expect(root.querySelector('.settings-nav-active')?.textContent?.trim()).toBe('Themes')
    expect(root.querySelector('.breadcrumb')?.textContent).toContain('Settings')
    expect(root.querySelector('.breadcrumb [aria-current="page"]')?.textContent).toBe('Themes')
  })

  it('opens on the first section left when General is hidden', async () => {
    const { root, router } = await mountAt({ settingsSections: { hide: ['general'] } }, '/settings')
    expect(router.currentRoute.value.fullPath).toBe('/settings/presets')
    expect(names(root)).not.toContain('General')
  })

  it('replaces a section by its component, and adds one of its own', async () => {
    const Mine = defineComponent({ render: () => h('p', { class: 'mine' }, 'Mine') })
    const { root } = await mountAt(
      {
        settingsSections: {
          replace: { logs: { title: 'Journal', component: Mine } },
          add: [{ id: 'account', title: 'Account', component: Mine }]
        }
      },
      '/settings/logs'
    )
    expect(names(root).slice(-2)).toEqual(['Journal', 'Account'])
    expect(root.querySelector('.mine')?.textContent).toBe('Mine')
  })
})
