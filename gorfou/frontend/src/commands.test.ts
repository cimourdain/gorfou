/**
 * Tests of the template's command wrappers, whose IPC call is mocked. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { isPortable } from './commands'

// The Tauri IPC bridge does not exist under happy-dom: stub the commands.
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))

describe('isPortable', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset()
  })

  it('asks the template plugin and gives its answer, for both forms', async () => {
    vi.mocked(invoke).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    expect(await isPortable()).toBe(true)
    expect(await isPortable()).toBe(false)
    expect(invoke).toHaveBeenCalledWith('plugin:template|is_portable')
  })

  it('rejects when the command is refused', async () => {
    vi.mocked(invoke).mockRejectedValue('template.is_portable not allowed')
    await expect(isPortable()).rejects.toBe('template.is_portable not allowed')
  })
})
