/**
 * Tests of the Settings → Sync section and of the sync store: the destinations the application
 * offers, the fields of each, the warnings (an unencrypted FTP connection, an unprotected remote
 * file), saving without ever showing a secret back, the connection test with the host key to
 * confirm or refused, syncing and its failure, the Google sign-in, the versions set aside, and the
 * notification of a failed run, once. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { listen } from '@tauri-apps/api/event'
import { openUrl } from '@tauri-apps/plugin-opener'
import { isPermissionGranted, sendNotification } from '@tauri-apps/plugin-notification'
import * as commands from '../commands'
import { createTemplateApp } from '../app'
import { createSyncStore } from '../syncStore'

vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl: vi.fn() }))
vi.mock('@tauri-apps/plugin-notification', () => ({
  isPermissionGranted: vi.fn(),
  requestPermission: vi.fn(),
  sendNotification: vi.fn()
}))
vi.mock('../commands', () => ({
  collectionGet: vi.fn(async () => ({ items: [], deletions: [] })),
  listElements: vi.fn(async () => []),
  securityStatus: vi.fn(async () => ({ enabled: false, unlocked: true })),
  storageLoad: vi.fn(async () => null),
  storageSave: vi.fn(),
  syncDiscard: vi.fn(),
  syncGoogleSignIn: vi.fn(),
  syncGoogleSignOut: vi.fn(),
  syncNow: vi.fn(),
  syncRestore: vi.fn(),
  syncSecretsSet: vi.fn(),
  syncSettingsSet: vi.fn(),
  syncState: vi.fn(),
  syncTest: vi.fn(),
  syncTrustHost: vi.fn()
}))

const settings: commands.SyncSettings = {
  destination: null,
  host: '',
  port: 0,
  username: '',
  path: '',
  auth: 'password',
  keyPath: '',
  ftpTls: true,
  protect: false,
  paused: false,
  knownHosts: []
}
const status = (over: Partial<commands.SyncStatus> = {}): commands.SyncStatus => ({
  settings,
  hasPassword: false,
  hasKeyPassphrase: false,
  hasFilePassword: false,
  hasGoogleAccess: false,
  destinations: [
    { id: 'sftp', label: 'SFTP (SSH)' },
    { id: 'ftp', label: 'FTP / FTPS' },
    { id: 'drive', label: 'Google Drive' }
  ],
  last: null,
  setAside: [],
  backups: 0,
  running: false,
  secretsEncrypted: false,
  fileName: 'gorfou-sync.json',
  automatic: true,
  ...over
})

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(commands.syncState).mockReset().mockResolvedValue(status())
  for (const name of [
    'syncDiscard',
    'syncGoogleSignOut',
    'syncRestore',
    'syncSecretsSet',
    'syncSettingsSet',
    'syncTrustHost'
  ] as const) {
    vi.mocked(commands[name]).mockReset().mockResolvedValue(undefined as never)
  }
  vi.mocked(commands.syncNow).mockReset().mockResolvedValue({
    at: 1,
    ok: true,
    message: 'Both sides were brought up to date.',
    changedLocal: true,
    changedRemote: true,
    setAside: 0
  })
  vi.mocked(commands.syncTest).mockReset().mockResolvedValue({ ok: true, message: 'The connection works.', hostKey: null })
  vi.mocked(commands.syncGoogleSignIn).mockReset().mockResolvedValue('https://accounts.example/sign-in')
  vi.mocked(openUrl).mockReset()
})

/**
 * Mounts the application on the sync section, with the store read.
 *
 * @returns the element holding the application.
 * @example
 * const root = await mountSync()
 */
async function mountSync() {
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.security.refresh()
  await started.sync.refresh()
  await started.router.push('/settings/sync')
  await flushPromises()
  return root
}

/**
 * Chooses a destination.
 *
 * @param root - the element to search.
 * @param value - "sftp", "ftp" or "drive".
 * @example
 * await choose(root, 'ftp')
 */
async function choose(root: HTMLElement, value: string): Promise<void> {
  const select = root.querySelector<HTMLSelectElement>('[data-test="destination"]')!
  select.value = value
  select.dispatchEvent(new Event('change'))
  await flushPromises()
}

/**
 * Types in the input of a label.
 *
 * @param root - the element to search.
 * @param label - the start of the label's text.
 * @param value - what to type.
 * @example
 * await type(root, 'Server', 'sync.example.org')
 */
async function type(root: HTMLElement, label: string, value: string): Promise<void> {
  const input = [...root.querySelectorAll('label')]
    .find((l) => l.textContent?.trim().startsWith(label))
    ?.querySelector('input')
  if (!input) throw new Error(`no field ${label}`)
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

/**
 * Clicks the button with a text.
 *
 * @param root - the element to search.
 * @param text - the start of the button's text.
 * @example
 * await click(root, 'Sync now')
 */
async function click(root: HTMLElement, text: string): Promise<void> {
  const button = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text))
  if (!button) throw new Error(`no button ${text}`)
  button.click()
  await flushPromises()
}

describe('the destinations', () => {
  it('says so when the application offers no sync', async () => {
    vi.mocked(commands.syncState).mockRejectedValue('the application offers no sync')
    const root = await mountSync()
    expect(root.textContent).toContain('This application offers no sync')
    expect(root.querySelector('[data-test="destination"]')).toBeNull()
  })

  it('offers what the application declares and says what is synchronized', async () => {
    vi.mocked(commands.syncState).mockResolvedValue(
      status({ destinations: [{ id: 'ftp', label: 'FTP / FTPS' }] })
    )
    const root = await mountSync()
    const options = [...root.querySelectorAll('[data-test="destination"] option')].map((o) => o.textContent)
    expect(options).toEqual(['None (sync is off)', 'FTP / FTPS'])
    expect(root.textContent).toContain('The List presets, the custom themes and the application')
  })

  it('shows the fields of a server, and the warning of an FTP connection that is not encrypted', async () => {
    const root = await mountSync()
    await choose(root, 'ftp')
    expect(root.textContent).toContain('Server')
    expect(root.querySelector('[data-test="ftp-warning"]')).toBeNull()
    const tls = root.querySelector<HTMLInputElement>('[data-test="ftp-tls"]')!
    tls.checked = false
    tls.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(root.querySelector('[data-test="ftp-warning"]')?.textContent).toContain('travel')
    await choose(root, 'sftp')
    expect(root.querySelector('[data-test="ftp-tls"]')).toBeNull()
    expect(root.textContent).toContain('Sign in with')
  })
})

describe('the remote file', () => {
  it('warns that it is readable until a password protects it', async () => {
    const root = await mountSync()
    await choose(root, 'ftp')
    expect(root.querySelector('[data-test="unprotected-warning"]')?.textContent).toContain('not protected')
    const protect = root.querySelector<HTMLInputElement>('[data-test="protect"]')!
    protect.checked = true
    protect.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(root.querySelector('[data-test="unprotected-warning"]')).toBeNull()
    expect(root.textContent).toContain('File password')
  })

  it('says where the secrets are kept, with and without an application password', async () => {
    const root = await mountSync()
    await choose(root, 'ftp')
    expect(root.querySelector('[data-test="secrets-storage"]')?.textContent).toContain('readable by anyone')
    vi.mocked(commands.syncState).mockResolvedValue(status({ secretsEncrypted: true }))
    const encrypted = await mountSync()
    await choose(encrypted, 'ftp')
    expect(encrypted.querySelector('[data-test="secrets-storage"]')?.textContent).toContain('stored encrypted')
  })
})

describe('saving', () => {
  it('sends the settings and the typed secrets, and never shows a secret back', async () => {
    vi.mocked(commands.syncState).mockResolvedValue(status({ hasPassword: true }))
    const root = await mountSync()
    await choose(root, 'ftp')
    await type(root, 'Server', 'ftp.example.org')
    await type(root, 'Password', 'a secret value')
    await click(root, 'Save')
    expect(commands.syncSettingsSet).toHaveBeenCalledWith(
      expect.objectContaining({ destination: 'ftp', host: 'ftp.example.org' })
    )
    expect(commands.syncSecretsSet).toHaveBeenCalledWith({ password: 'a secret value' })
    const field = [...root.querySelectorAll('label')]
      .find((l) => l.textContent?.trim().startsWith('Password'))!
      .querySelector('input')!
    expect(field.value).toBe('')
    expect(field.placeholder).toContain('Set')
    expect(root.textContent).not.toContain('a secret value')
  })

  it('shows why a save failed', async () => {
    vi.mocked(commands.syncSettingsSet).mockRejectedValue('the data is locked')
    const root = await mountSync()
    await choose(root, 'ftp')
    await click(root, 'Save')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('locked')
  })
})

describe('the connection test', () => {
  it('shows the key of an unknown server and trusts it only once confirmed', async () => {
    vi.mocked(commands.syncTest)
      .mockResolvedValueOnce({
        ok: false,
        message: 'This server is not known yet.',
        hostKey: { fingerprint: 'SHA256:abc', changed: false }
      })
      .mockResolvedValue({ ok: true, message: 'The connection works.', hostKey: null })
    const root = await mountSync()
    await choose(root, 'sftp')
    await click(root, 'Test the connection')
    expect(root.querySelector('[data-test="fingerprint"]')?.textContent).toBe('SHA256:abc')
    expect(commands.syncTrustHost).not.toHaveBeenCalled()
    await click(root, 'Trust this server')
    expect(commands.syncTrustHost).toHaveBeenCalledWith('SHA256:abc')
    expect(root.querySelector('[data-test="test-result"]')?.textContent).toContain('works')
  })

  it('refuses a changed key, warns, and trusts the new one only on a deliberate click', async () => {
    vi.mocked(commands.syncTest).mockResolvedValue({
      ok: false,
      message: 'The key changed.',
      hostKey: { fingerprint: 'SHA256:new', changed: true }
    })
    const root = await mountSync()
    await choose(root, 'sftp')
    await click(root, 'Test the connection')
    expect(root.textContent).not.toContain('Trust this server')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('do not continue')
    expect(commands.syncTrustHost).not.toHaveBeenCalled()
    await click(root, 'Trust the new key')
    expect(commands.syncTrustHost).toHaveBeenCalledWith('SHA256:new')
  })
})

describe('syncing', () => {
  it('saves, syncs and says what happened', async () => {
    const root = await mountSync()
    await choose(root, 'ftp')
    await click(root, 'Sync now')
    expect(commands.syncSettingsSet).toHaveBeenCalled()
    expect(commands.syncNow).toHaveBeenCalled()
    expect(root.textContent).toContain('Both sides were brought up to date.')
  })

  it('explains a failure', async () => {
    vi.mocked(commands.syncNow).mockRejectedValue('The server can’t be reached.')
    const root = await mountSync()
    await choose(root, 'ftp')
    await click(root, 'Sync now')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('can’t be reached')
  })

  it('shows the last result, and pauses the automatic sync', async () => {
    vi.mocked(commands.syncState).mockResolvedValue(
      status({
        settings: { ...settings, destination: 'ftp' },
        last: { at: 5, ok: false, message: 'The server can’t be reached.', changedLocal: false, changedRemote: false, setAside: 0 }
      })
    )
    const root = await mountSync()
    expect(root.querySelector('[data-test="last"]')?.textContent).toContain('Failed')
    const paused = root.querySelector<HTMLInputElement>('[data-test="paused"]')!
    paused.checked = true
    paused.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(commands.syncSettingsSet).toHaveBeenCalledWith(expect.objectContaining({ paused: true }))
  })

  it('offers no pause where the application declares no automatic sync', async () => {
    vi.mocked(commands.syncState).mockResolvedValue(
      status({ settings: { ...settings, destination: 'ftp' }, automatic: false })
    )
    const root = await mountSync()
    expect(root.querySelector('[data-test="paused"]')).toBeNull()
  })
})

describe('Google Drive', () => {
  it('opens the sign-in in the browser, then offers to sign out once signed in', async () => {
    const root = await mountSync()
    await choose(root, 'drive')
    await click(root, 'Sign in to Google')
    expect(openUrl).toHaveBeenCalledWith('https://accounts.example/sign-in')
    vi.mocked(commands.syncState).mockResolvedValue(
      status({ settings: { ...settings, destination: 'drive' }, hasGoogleAccess: true })
    )
    const signedIn = await mountSync()
    expect(signedIn.textContent).toContain('Signed in to Google')
    await click(signedIn, 'Sign out')
    expect(commands.syncGoogleSignOut).toHaveBeenCalled()
  })
})

describe('the versions set aside', () => {
  it('lists them and restores or forgets one', async () => {
    vi.mocked(commands.syncState).mockResolvedValue(
      status({
        setAside: [
          { index: 0, kind: 'presets', label: 'Work', side: 'local', reason: 'Changed on both sides.', when: 9 }
        ]
      })
    )
    const root = await mountSync()
    expect(root.querySelector('[data-test="aside"]')?.textContent).toContain('Preset “Work”')
    await click(root, 'Restore')
    expect(commands.syncRestore).toHaveBeenCalledWith(0)
    await click(root, 'Forget')
    expect(commands.syncDiscard).toHaveBeenCalledWith(0)
  })
})

describe('the sync store', () => {
  /** A failed status. */
  const failed = (message: string) =>
    status({ last: { at: 1, ok: false, message, changedLocal: false, changedRemote: false, setAside: 0 } })

  it('announces a failed run once, again only when the message changes or after a success', async () => {
    vi.mocked(isPermissionGranted).mockResolvedValue(true)
    vi.mocked(sendNotification).mockReset()
    let push: (event: { payload: commands.SyncStatus }) => void = () => {}
    vi.mocked(listen).mockImplementation(async (_name, handler) => {
      push = handler as typeof push
      return () => {}
    })
    const store = createSyncStore()
    await store.start()
    const send = async (next: commands.SyncStatus) => {
      push({ payload: next })
      await flushPromises()
    }
    await send(failed('The server can’t be reached.'))
    await send(failed('The server can’t be reached.'))
    expect(sendNotification).toHaveBeenCalledTimes(1)
    await send(failed('The file is damaged.'))
    expect(sendNotification).toHaveBeenCalledTimes(2)
    await send(status({ last: { at: 2, ok: true, message: 'ok', changedLocal: false, changedRemote: false, setAside: 0 } }))
    await send(failed('The file is damaged.'))
    expect(sendNotification).toHaveBeenCalledTimes(3)
  })

  it('sends nothing without the permission', async () => {
    vi.mocked(isPermissionGranted).mockResolvedValue(false)
    vi.mocked(sendNotification).mockReset()
    let push: (event: { payload: commands.SyncStatus }) => void = () => {}
    vi.mocked(listen).mockImplementation(async (_name, handler) => {
      push = handler as typeof push
      return () => {}
    })
    const store = createSyncStore()
    await store.start()
    push({ payload: failed('Nope.') })
    await flushPromises()
    expect(sendNotification).not.toHaveBeenCalled()
  })
})
