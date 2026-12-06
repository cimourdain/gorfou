/**
 * Tests of the About page: it shows another application's values, the version and the links, adds
 * the application's own content, and offers the check, the update and the changelog. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { getName, getVersion } from '@tauri-apps/api/app'
import { openUrl } from '@tauri-apps/plugin-opener'
import AboutPage from './AboutPage.vue'
import { UPDATE_STORE, type UpdateStore } from '../updateStore'
import type { AboutInfo } from '../about'

vi.mock('@tauri-apps/api/app', () => ({ getName: vi.fn(), getVersion: vi.fn() }))
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl: vi.fn() }))

const info: AboutInfo = {
  name: 'Notes',
  description: 'Takes notes.',
  icon: 'notes.svg',
  repository: 'ada/notes',
  releasesUrl: 'https://github.com/ada/notes/releases',
  documentationUrl: 'https://ada.github.io/notes/',
  author: 'Ada Example',
  license: 'Apache-2.0'
}

/** A store with what a test sets. */
function fakeStore(over: Partial<Record<keyof UpdateStore, unknown>> = {}): UpdateStore {
  return {
    version: ref('1.0.0'),
    status: ref('idle'),
    latest: ref(null),
    releases: ref([]),
    canInstall: ref(false),
    error: ref(''),
    checkedAt: ref(null),
    check: vi.fn(async () => {}),
    install: vi.fn(async () => {}),
    seeRelease: vi.fn(async () => {}),
    start: vi.fn(async () => {}),
    ...over
  } as UpdateStore
}

/** Mounts the page with a store. */
async function show(store: UpdateStore | null, slot = '') {
  const wrapper = mount(AboutPage, {
    props: { info },
    slots: slot ? { default: slot } : {},
    global: { provide: store ? { [UPDATE_STORE as symbol]: store } : {} }
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.mocked(getName).mockReset().mockResolvedValue('Notes - DEV')
  vi.mocked(getVersion).mockReset().mockResolvedValue('1.0.0')
  vi.mocked(openUrl).mockReset()
})
afterEach(() => vi.restoreAllMocks())

describe('what the page shows', () => {
  it("shows another application's values, Tauri's name and version, and its own content", async () => {
    const wrapper = await show(fakeStore(), '<p class="extra">Thanks to Grace.</p>')
    expect(wrapper.find('.about-name').text()).toBe('Notes - DEV')
    expect(wrapper.find('[data-test="version"]').text()).toBe('Version 1.0.0')
    expect(wrapper.text()).toContain('Takes notes.')
    expect(wrapper.text()).toContain('Ada Example')
    expect(wrapper.text()).toContain('Apache-2.0')
    expect(wrapper.find('img').attributes('src')).toBe('notes.svg')
    expect(wrapper.find('.extra').text()).toBe('Thanks to Grace.')
    expect(wrapper.text()).not.toContain('Gorfou')
  })

  it('opens the links in the system browser', async () => {
    const wrapper = await show(fakeStore())
    const links = wrapper.findAll('.about-links a')
    expect(links.map((l) => l.text())).toEqual(['Repository', 'Releases', 'Documentation'])
    await links[0].trigger('click')
    expect(openUrl).toHaveBeenLastCalledWith('https://github.com/ada/notes')
    await links[2].trigger('click')
    expect(openUrl).toHaveBeenLastCalledWith('https://ada.github.io/notes/')
  })

  it('shows without the updates outside the application', async () => {
    const wrapper = await show(null)
    expect(wrapper.find('.about-updates').exists()).toBe(false)
  })
})

describe('the updates', () => {
  it('checks on demand and shows the outcomes', async () => {
    const store = fakeStore()
    const wrapper = await show(store)
    await wrapper.find('.about-button').trigger('click')
    expect(store.check).toHaveBeenCalledWith(false)
    store.status.value = 'current'
    await flushPromises()
    expect(wrapper.find('[data-test="up-to-date"]').exists()).toBe(true)
    store.status.value = 'error'
    store.error.value = 'offline'
    await flushPromises()
    expect(wrapper.find('[data-test="update-error"]').text()).toContain('offline')
  })

  it('lists every newer release, and offers to update and restart where it can', async () => {
    const releases = [
      { version: '1.2.0', notes: 'Added B', url: 'u2', date: '2026-12-02T00:00:00Z' },
      { version: '1.1.0', notes: '', url: 'u1', date: '' }
    ]
    const store = fakeStore({
      status: ref('available'),
      latest: ref(releases[0]),
      releases: ref(releases),
      canInstall: ref(true)
    })
    const wrapper = await show(store)
    expect(wrapper.find('[data-test="update-available"]').text()).toContain('1.2.0')
    const shown = wrapper.findAll('[data-test="release"]')
    expect(shown).toHaveLength(2)
    expect(shown[0].text()).toContain('Added B')
    expect(shown[1].text()).toContain('No notes were published')
    const buttons = wrapper.findAll('.about-button').map((b) => b.text())
    expect(buttons).toEqual(['Check for updates', 'Update and restart'])
    await wrapper.findAll('.about-button')[1].trigger('click')
    expect(store.install).toHaveBeenCalled()
  })

  it('offers to see the release where the application cannot update itself', async () => {
    const release = { version: '1.1.0', notes: 'N', url: 'u', date: '' }
    const store = fakeStore({ status: ref('available'), latest: ref(release), releases: ref([release]) })
    const wrapper = await show(store)
    const see = wrapper.findAll('.about-button')[1]
    expect(see.text()).toBe('See the release')
    await see.trigger('click')
    expect(store.seeRelease).toHaveBeenCalled()
  })
})
