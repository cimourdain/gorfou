/**
 * Tests of the Settings → Logs section: the default range, the regex search with its invalid
 * expression, the empty result and the clear dialog with its two modes and its confirmation.
 * Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import * as commands from '../commands'
import { createTemplateApp } from '../app'

vi.mock('../commands', () => ({
  clearLogs: vi.fn(),
  collectionGet: vi.fn(async () => ({ items: [], deletions: [] })),
  listElements: vi.fn(async () => []),
  searchLogs: vi.fn(),
  securityStatus: vi.fn(async () => ({ enabled: false, unlocked: true })),
  storageLoad: vi.fn(async () => null),
  storageSave: vi.fn()
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})
beforeEach(() => {
  vi.mocked(commands.searchLogs)
    .mockReset()
    .mockResolvedValue([
      { timestamp: 2000, level: 'INFO', target: 'app', message: 'The task finished' },
      { timestamp: 1000, level: 'ERROR', target: 'app', message: 'The disk is full' }
    ])
  vi.mocked(commands.clearLogs).mockReset().mockResolvedValue(2)
})

/**
 * Mounts the application on the logs.
 *
 * @returns the element holding the application.
 * @example
 * const root = await mountLogs()
 */
async function mountLogs() {
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.security.refresh()
  await started.router.push('/settings/logs')
  await flushPromises()
  return root
}

/**
 * Sets an input of the page.
 *
 * @param root - the element to search.
 * @param selector - the input's selector.
 * @param value - the value.
 * @example
 * await setInput(root, 'input[type="search"]', 'error')
 */
async function setInput(root: HTMLElement, selector: string, value: string): Promise<void> {
  const input = root.querySelector<HTMLInputElement>(selector)!
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

/**
 * Clicks the first button with a text.
 *
 * @param root - the element to search.
 * @param text - the start of its text.
 * @example
 * await click(root, 'Refresh')
 */
async function click(root: HTMLElement, text: string): Promise<void> {
  const button = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text))
  if (!button) throw new Error(`no button ${text}`)
  button.click()
  await flushPromises()
}

describe('Settings → Logs', () => {
  it('searches the last 10 minutes up to now by default and lists the entries', async () => {
    const before = Date.now()
    const root = await mountLogs()
    const [pattern, start, end] = vi.mocked(commands.searchLogs).mock.calls[0]
    expect(pattern).toBe('')
    // The input has a minute's precision, and the end of its minute is included.
    expect(end - start).toBeGreaterThanOrEqual(9 * 60_000)
    expect(end - start).toBeLessThanOrEqual(11 * 60_000)
    expect(Math.abs(end - before)).toBeLessThan(2 * 60_000)
    const rows = [...root.querySelectorAll('.log')]
    expect(rows.map((r) => r.querySelector('.log-message')?.textContent)).toEqual([
      'The task finished',
      'The disk is full'
    ])
  })

  it('searches with the typed expression, and says when nothing matches', async () => {
    const root = await mountLogs()
    vi.mocked(commands.searchLogs).mockResolvedValue([])
    await setInput(root, 'input[type="search"]', 'nothing here')
    expect(vi.mocked(commands.searchLogs).mock.lastCall?.[0]).toBe('nothing here')
    expect(root.querySelector('.logs-empty')?.textContent).toContain('No log entry matches')
  })

  it('shows nothing and flags an invalid expression, without asking the backend', async () => {
    const root = await mountLogs()
    const calls = vi.mocked(commands.searchLogs).mock.calls.length
    await setInput(root, 'input[type="search"]', '(')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('not valid')
    expect(root.querySelectorAll('.log')).toHaveLength(0)
    expect(vi.mocked(commands.searchLogs).mock.calls.length).toBe(calls)
  })

  it('shows only the entries at the minimum level or more severe', async () => {
    const root = await mountLogs()
    const calls = vi.mocked(commands.searchLogs).mock.calls.length
    const select = root.querySelector<HTMLSelectElement>('[data-test="min-level"]')!
    select.value = 'ERROR'
    select.dispatchEvent(new Event('change'))
    await flushPromises()
    expect([...root.querySelectorAll('.log')].map((r) => r.getAttribute('data-level'))).toEqual(['ERROR'])
    select.value = 'WARN'
    select.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(root.querySelectorAll('.log')).toHaveLength(1)
    select.value = 'INFO'
    select.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(root.querySelectorAll('.log')).toHaveLength(2)
    // The level is a filter on what was found: the backend is not asked again.
    expect(vi.mocked(commands.searchLogs).mock.calls.length).toBe(calls)
  })

  it('lets the user move the range', async () => {
    const root = await mountLogs()
    await setInput(root, 'input[type="datetime-local"]', '2026-12-01T08:00')
    const [, start] = vi.mocked(commands.searchLogs).mock.lastCall!
    expect(start).toBe(new Date('2026-12-01T08:00').getTime())
  })
})

describe('clearing the logs', () => {
  it('asks to choose, then to confirm, before deleting all of them', async () => {
    const root = await mountLogs()
    await click(root, 'Clear logs')
    expect(root.querySelector('[role="dialog"]')).not.toBeNull()
    await click(root, 'Continue')
    expect(commands.clearLogs).not.toHaveBeenCalled()
    expect(root.querySelector('[role="dialog"]')?.textContent).toContain('cannot be undone')
    await click(root, 'Delete the logs')
    expect(commands.clearLogs).toHaveBeenCalledWith({ kind: 'all' })
    expect(root.querySelector('[role="status"]')?.textContent).toContain('2 log entries deleted')
  })

  it('deletes only the logs older than the chosen date, and can be cancelled', async () => {
    const root = await mountLogs()
    await click(root, 'Clear logs')
    const older = root.querySelector<HTMLInputElement>('input[type="radio"][value="before"]')!
    older.checked = true
    older.dispatchEvent(new Event('change'))
    await flushPromises()
    await setInput(root, '[role="dialog"] input[type="datetime-local"]', '2026-12-01T08:00')
    await click(root, 'Continue')
    await click(root, 'Delete the logs')
    expect(commands.clearLogs).toHaveBeenCalledWith({
      kind: 'before',
      at: new Date('2026-12-01T08:00').getTime()
    })
    await click(root, 'Clear logs')
    await click(root, 'Cancel')
    expect(root.querySelector('[role="dialog"]')).toBeNull()
  })
})
