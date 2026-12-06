/**
 * Tests of the update store: the check through the signed manifest or through GitHub, the silent
 * automatic check and the reported manual one, the install and the release page. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getVersion } from '@tauri-apps/api/app'
import { openUrl } from '@tauri-apps/plugin-opener'
import { check } from '@tauri-apps/plugin-updater'
import { appRestart, updatesCanInstall } from './commands'
import { createUpdateStore } from './updateStore'
import { fetchReleases } from './updates'

vi.mock('@tauri-apps/api/app', () => ({ getVersion: vi.fn(), getName: vi.fn() }))
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl: vi.fn() }))
vi.mock('@tauri-apps/plugin-updater', () => ({ check: vi.fn() }))
vi.mock('./commands', () => ({ appRestart: vi.fn(), updatesCanInstall: vi.fn() }))
vi.mock('./updates', async (original) => ({
  ...(await original<typeof import('./updates')>()),
  fetchReleases: vi.fn()
}))

const release = (version: string) => ({
  version,
  notes: `Notes ${version}`,
  url: `https://example.org/${version}`,
  date: ''
})

beforeEach(() => {
  vi.mocked(getVersion).mockReset().mockResolvedValue('1.0.0')
  vi.mocked(updatesCanInstall).mockReset().mockResolvedValue(false)
  vi.mocked(check).mockReset().mockResolvedValue(null)
  vi.mocked(fetchReleases).mockReset().mockResolvedValue([])
  vi.mocked(openUrl).mockReset()
  vi.mocked(appRestart).mockReset()
})

describe('the check', () => {
  it('reads GitHub where the application cannot update itself, and lists every newer release', async () => {
    vi.mocked(fetchReleases).mockResolvedValue([release('1.2.0'), release('1.1.0')])
    const store = createUpdateStore('o/n')
    await store.check()
    expect(check).not.toHaveBeenCalled()
    expect(store.status.value).toBe('available')
    expect(store.latest.value?.version).toBe('1.2.0')
    expect(store.releases.value.map((r) => r.version)).toEqual(['1.2.0', '1.1.0'])
    expect(store.canInstall.value).toBe(false)
    expect(fetchReleases).toHaveBeenCalledWith('o/n', '1.0.0')
  })

  it('says up to date when nothing is newer', async () => {
    const store = createUpdateStore('o/n')
    await store.check()
    expect(store.status.value).toBe('current')
    expect(store.checkedAt.value).not.toBeNull()
  })

  it('reads the signed manifest where it can install, and adds its release when GitHub lacks it', async () => {
    vi.mocked(updatesCanInstall).mockResolvedValue(true)
    vi.mocked(check).mockResolvedValue({ version: '1.1.0', body: 'Fixes', date: '2026-12-01' } as never)
    const store = createUpdateStore('o/n')
    await store.check()
    expect(store.canInstall.value).toBe(true)
    expect(store.latest.value).toMatchObject({ version: '1.1.0', notes: 'Fixes' })
  })

  it('keeps the update the manifest found even when the notes cannot be read', async () => {
    vi.mocked(updatesCanInstall).mockResolvedValue(true)
    vi.mocked(check).mockResolvedValue({ version: '1.1.0' } as never)
    vi.mocked(fetchReleases).mockRejectedValue(new Error('offline'))
    const store = createUpdateStore('o/n')
    await store.check()
    expect(store.status.value).toBe('available')
  })

  it('is silent when an automatic check fails, and reports a manual one', async () => {
    vi.mocked(fetchReleases).mockRejectedValue(new Error('offline'))
    const store = createUpdateStore('o/n')
    await store.check(true)
    expect(store.status.value).toBe('idle')
    expect(store.error.value).toBe('')
    await store.check(false)
    expect(store.status.value).toBe('error')
    expect(store.error.value).toBe('offline')
  })
})

describe('the actions', () => {
  it('installs the update, then restarts', async () => {
    const downloadAndInstall = vi.fn(async () => {})
    vi.mocked(updatesCanInstall).mockResolvedValue(true)
    vi.mocked(check).mockResolvedValue({ version: '1.1.0', downloadAndInstall } as never)
    const store = createUpdateStore('o/n')
    await store.check()
    await store.install()
    expect(downloadAndInstall).toHaveBeenCalled()
    expect(appRestart).toHaveBeenCalled()
  })

  it('reports a failed install and does not restart', async () => {
    vi.mocked(updatesCanInstall).mockResolvedValue(true)
    vi.mocked(check).mockResolvedValue({
      version: '1.1.0',
      downloadAndInstall: vi.fn(async () => {
        throw new Error('signature mismatch')
      })
    } as never)
    const store = createUpdateStore('o/n')
    await store.check()
    await store.install()
    expect(store.status.value).toBe('error')
    expect(store.error.value).toContain('signature')
    expect(appRestart).not.toHaveBeenCalled()
  })

  it('opens the release page, or the releases when none is known', async () => {
    vi.mocked(fetchReleases).mockResolvedValue([release('1.1.0')])
    const store = createUpdateStore('o/n')
    await store.seeRelease()
    expect(openUrl).toHaveBeenLastCalledWith('https://github.com/o/n/releases')
    await store.check()
    await store.seeRelease()
    expect(openUrl).toHaveBeenLastCalledWith('https://example.org/1.1.0')
  })
})

describe('start', () => {
  it('checks once at start, then again on the interval', async () => {
    vi.useFakeTimers()
    const store = createUpdateStore('o/n')
    await store.start()
    await store.start()
    expect(fetchReleases).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000)
    expect(fetchReleases).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})
