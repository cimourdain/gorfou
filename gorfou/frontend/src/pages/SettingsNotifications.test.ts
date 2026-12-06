/**
 * Tests of the Settings → Notifications section: the permission flow (granted, asked, denied) and
 * the report of a notification sent or failed. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import {
  isPermissionGranted,
  requestPermission,
  sendNotification
} from '@tauri-apps/plugin-notification'
import { createTemplateApp } from '../app'
import identity from '../../../../app.identity.json' with { type: 'json' }

vi.mock('@tauri-apps/plugin-notification', () => ({
  isPermissionGranted: vi.fn(),
  requestPermission: vi.fn(),
  sendNotification: vi.fn()
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(isPermissionGranted).mockReset().mockResolvedValue(true)
  vi.mocked(requestPermission).mockReset().mockResolvedValue('granted')
  vi.mocked(sendNotification).mockReset()
})

/**
 * Mounts the application on the notification settings and clicks the test button.
 *
 * @returns the element holding the application.
 * @example
 * const root = await sendTest()
 */
async function sendTest() {
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.router.push('/settings/notifications')
  await started.security.refresh()
  await flushPromises()
  root.querySelector('button.notification-button')!.dispatchEvent(new Event('click'))
  await flushPromises()
  return root
}

describe('Settings → Notifications', () => {
  it('sends the dummy notification when the permission is granted, without asking', async () => {
    const root = await sendTest()
    expect(requestPermission).not.toHaveBeenCalled()
    expect(sendNotification).toHaveBeenCalledWith({
      title: `${identity.name} — Test notification`,
      body: 'This is a dummy notification.'
    })
    expect(root.querySelector('[role="status"]')?.textContent).toContain('was sent')
  })

  it('asks for the permission when it was not decided, then sends', async () => {
    vi.mocked(isPermissionGranted).mockResolvedValue(false)
    await sendTest()
    expect(requestPermission).toHaveBeenCalled()
    expect(sendNotification).toHaveBeenCalled()
  })

  it('explains a denied permission and sends nothing', async () => {
    vi.mocked(isPermissionGranted).mockResolvedValue(false)
    vi.mocked(requestPermission).mockResolvedValue('denied')
    const root = await sendTest()
    expect(sendNotification).not.toHaveBeenCalled()
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('permission was denied')
  })

  it('reports a failure of the plugin', async () => {
    vi.mocked(isPermissionGranted).mockRejectedValue('no plugin')
    const root = await sendTest()
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('could not be sent')
  })
})
