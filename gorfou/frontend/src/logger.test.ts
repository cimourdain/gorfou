/**
 * Tests of the frontend's logger: each level reaches the plugin's matching function with its
 * source, a failing plugin falls back to the console, and the console forwarding keeps the user's
 * data out. The plugin is mocked. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as plugin from '@tauri-apps/plugin-log'
import { createLogger, forwardConsole } from './logger'

vi.mock('@tauri-apps/plugin-log', () => ({
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  trace: vi.fn()
}))

const methods = ['error', 'warn', 'info', 'debug', 'trace'] as const

describe('createLogger', () => {
  beforeEach(() => {
    for (const method of methods) vi.mocked(plugin[method]).mockReset().mockResolvedValue()
  })

  it('sends each level to the matching function, `verbose` as `trace`, with its source', () => {
    const log = createLogger('home')
    log.error('e')
    log.warn('w')
    log.info('i')
    log.debug('d')
    log.verbose('v')
    expect(plugin.error).toHaveBeenCalledWith('[home] e')
    expect(plugin.warn).toHaveBeenCalledWith('[home] w')
    expect(plugin.info).toHaveBeenCalledWith('[home] i')
    expect(plugin.debug).toHaveBeenCalledWith('[home] d')
    expect(plugin.trace).toHaveBeenCalledWith('[home] v')
  })

  it("falls back to the browser's console when the plugin is unavailable", async () => {
    vi.mocked(plugin.info).mockRejectedValue(new Error('no Tauri'))
    const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    createLogger('home').info('hello')
    await vi.waitFor(() => expect(spy).toHaveBeenCalledWith('[home] hello'))
    spy.mockRestore()
  })
})

describe('forwardConsole', () => {
  const saved = { ...console }
  beforeEach(() => {
    for (const method of methods) vi.mocked(plugin[method]).mockReset().mockResolvedValue()
  })
  afterEach(() => Object.assign(console, saved))

  it('sends console calls to the logger, and says nothing of an object or a stack', () => {
    vi.spyOn(console, 'debug').mockImplementation(() => undefined)
    forwardConsole()
    console.debug('[application] Calling', { secret: 'x' })
    console.error('[application] failed:', new Error('boom'))
    expect(plugin.debug).toHaveBeenCalledWith('[application] Calling [Object]')
    expect(plugin.error).toHaveBeenCalledWith('[application] failed: Error: boom')
  })
})
