/**
 * Tests of the Settings → General section and of the unlock prompt: the data folder and its
 * relocation, the encryption status, the password's warning, the setting, changing and removal of
 * the password, and the shell that shows nothing but the prompt while the data is locked. Exports
 * nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { open } from '@tauri-apps/plugin-dialog'
import * as commands from '../commands'
import { createTemplateApp } from '../app'

vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }))
vi.mock('../commands', () => ({
  appRestart: vi.fn(),
  collectionGet: vi.fn(async () => ({ items: [], deletions: [] })),
  collectionPut: vi.fn(),
  collectionRemove: vi.fn(),
  dataFolder: vi.fn(),
  dataFolderDeletePrevious: vi.fn(),
  dataFolderOpen: vi.fn(),
  dataFolderRequestMove: vi.fn(),
  listElements: vi.fn(async () => []),
  securityChangePassword: vi.fn(),
  securityRemovePassword: vi.fn(),
  securitySetPassword: vi.fn(),
  securityStatus: vi.fn(),
  securityUnlock: vi.fn(),
  storageLoad: vi.fn(async () => null),
  storageSave: vi.fn(),
  storageDelete: vi.fn()
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(commands.dataFolder).mockReset().mockResolvedValue({
    path: '/home/ada/.local/share/notes',
    previous: null,
    error: null
  })
  vi.mocked(commands.securityStatus).mockReset().mockResolvedValue({ enabled: false, unlocked: true })
  for (const name of [
    'appRestart',
    'dataFolderDeletePrevious',
    'dataFolderOpen',
    'dataFolderRequestMove',
    'securityChangePassword',
    'securityRemovePassword',
    'securitySetPassword',
    'securityUnlock'
  ] as const) {
    vi.mocked(commands[name]).mockReset().mockResolvedValue(undefined as never)
  }
  vi.mocked(open).mockReset()
})

/**
 * Mounts the application on a route.
 *
 * @param path - the route to open.
 * @returns the element holding the application.
 * @example
 * const root = await mountAt('/settings/general')
 */
async function mountAt(path: string) {
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.router.push(path)
  await started.security.refresh()
  await flushPromises()
  return root
}

/**
 * Types in the input of a label.
 *
 * @param root - the element to search.
 * @param label - the start of the label's text.
 * @param value - what to type.
 * @example
 * await type(root, 'Current', 'secret')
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
 * await click(root, 'Unlock')
 */
async function click(root: HTMLElement, text: string): Promise<void> {
  const button = [...root.querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith(text)
  )
  if (!button) throw new Error(`no button ${text}`)
  button.click()
  await flushPromises()
}

describe('the data folder', () => {
  it('shows the path and that the data is not encrypted, and opens the folder', async () => {
    const root = await mountAt('/settings/general')
    expect(root.querySelector('[data-test="data-path"]')?.textContent).toBe('/home/ada/.local/share/notes')
    expect(root.querySelector('[data-test="encryption-status"]')?.textContent).toContain('Not encrypted')
    await click(root, 'Open the folder')
    expect(commands.dataFolderOpen).toHaveBeenCalled()
  })

  it('moves the data only after a folder is chosen, then restarts', async () => {
    vi.mocked(open).mockResolvedValue('/mnt/backup/notes')
    const root = await mountAt('/settings/general')
    expect(root.textContent).not.toContain('Restart and move my data')
    await click(root, 'Change folder')
    expect(root.textContent).toContain('/mnt/backup/notes')
    await click(root, 'Restart and move my data')
    expect(commands.dataFolderRequestMove).toHaveBeenCalledWith('/mnt/backup/notes')
    expect(commands.appRestart).toHaveBeenCalled()
  })

  it('explains a refused move and does not restart', async () => {
    vi.mocked(open).mockResolvedValue('/inside')
    vi.mocked(commands.dataFolderRequestMove).mockRejectedValue('choose a folder by its full path')
    const root = await mountAt('/settings/general')
    await click(root, 'Change folder')
    await click(root, 'Restart and move my data')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('choose a folder')
    expect(commands.appRestart).not.toHaveBeenCalled()
  })

  it('says why the last move failed, and deletes the old folder only after a confirmation', async () => {
    vi.mocked(commands.dataFolder)
      .mockResolvedValueOnce({ path: '/new', previous: '/old', error: 'the disk is full' })
      .mockResolvedValue({ path: '/new', previous: null, error: null })
    const root = await mountAt('/settings/general')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('the disk is full')
    await click(root, 'Delete the old folder')
    expect(commands.dataFolderDeletePrevious).not.toHaveBeenCalled()
    await click(root, 'Delete')
    expect(commands.dataFolderDeletePrevious).toHaveBeenCalled()
    expect(root.textContent).toContain('The old folder was deleted.')
  })
})

describe('the password', () => {
  it('shows the warning before a password is set', async () => {
    const root = await mountAt('/settings/general')
    expect(root.textContent).toContain('This password cannot be recovered')
    expect(root.textContent).toContain('Set a password')
    expect(root.textContent).not.toContain('Remove the password')
  })

  it('refuses a mismatched confirmation without calling the backend', async () => {
    const root = await mountAt('/settings/general')
    await type(root, 'New password', 'a long password')
    await type(root, 'Confirm', 'another one')
    await click(root, 'Set a password')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('differ')
    expect(commands.securitySetPassword).not.toHaveBeenCalled()
  })

  it('sets the password and then shows the encrypted status', async () => {
    const root = await mountAt('/settings/general')
    await type(root, 'New password', 'a long password')
    await type(root, 'Confirm', 'a long password')
    vi.mocked(commands.securityStatus).mockResolvedValue({ enabled: true, unlocked: true })
    await click(root, 'Set a password')
    expect(commands.securitySetPassword).toHaveBeenCalledWith('a long password')
    expect(root.querySelector('[data-test="encryption-status"]')?.textContent).toContain('Encrypted')
    expect(root.textContent).toContain('Change the password')
  })

  it('changes and removes the password with the current one, and shows a wrong one', async () => {
    vi.mocked(commands.securityStatus).mockResolvedValue({ enabled: true, unlocked: true })
    const root = await mountAt('/settings/general')
    vi.mocked(commands.securityChangePassword).mockRejectedValueOnce('wrong password')
    await type(root, 'Current', 'nope nope')
    await type(root, 'New password', 'a new password')
    await type(root, 'Confirm', 'a new password')
    await click(root, 'Change the password')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('wrong password')
    await click(root, 'Change the password')
    expect(commands.securityChangePassword).toHaveBeenLastCalledWith('nope nope', 'a new password')
    await type(root, 'Current', 'a new password')
    await click(root, 'Remove the password')
    expect(commands.securityRemovePassword).toHaveBeenCalledWith('a new password')
  })
})

describe('the unlock prompt', () => {
  it('shows nothing but the prompt while the data is locked, then the application', async () => {
    vi.mocked(commands.securityStatus).mockResolvedValue({ enabled: true, unlocked: false })
    const root = await mountAt('/settings/general')
    expect(root.querySelector('.unlock')).not.toBeNull()
    expect(root.querySelector('.shell')).toBeNull()
    expect(root.querySelector('nav')).toBeNull()

    vi.mocked(commands.securityUnlock).mockRejectedValueOnce('wrong password')
    await type(root, 'Password', 'wrong one')
    await click(root, 'Unlock')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('wrong password')
    expect(root.querySelector('.shell')).toBeNull()

    // The backend says so from the correct password on.
    vi.mocked(commands.securityStatus).mockResolvedValue({ enabled: true, unlocked: true })
    await type(root, 'Password', 'a long password')
    await click(root, 'Unlock')
    expect(commands.securityUnlock).toHaveBeenLastCalledWith('a long password')
    await vi.waitFor(() => expect(root.querySelector('.unlock')).toBeNull())
    expect(root.querySelector('.shell')).not.toBeNull()
  })

  it('loads the saved items only once unlocked', async () => {
    vi.mocked(commands.securityStatus).mockResolvedValue({ enabled: true, unlocked: false })
    const started = createTemplateApp({}, createMemoryHistory())
    await started.security.refresh()
    let released = false
    void started.security.whenUnlocked().then(() => (released = true))
    await flushPromises()
    expect(released).toBe(false)
    await started.security.unlock('a long password')
    await flushPromises()
    expect(released).toBe(true)
  })
})
