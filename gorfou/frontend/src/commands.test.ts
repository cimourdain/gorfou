/**
 * Tests of the template's command wrappers, whose IPC call is mocked. Exports nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { invoke } from '@tauri-apps/api/core'
import { isPortable, listElements } from './commands'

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

describe('listElements', () => {
  beforeEach(() => {
    vi.mocked(invoke).mockReset()
  })

  it('asks the template plugin for the elements', async () => {
    const elements = [{ id: 'a', title: 'A', values: {}, modified: 1 }]
    vi.mocked(invoke).mockResolvedValue(elements)
    expect(await listElements()).toEqual(elements)
    expect(invoke).toHaveBeenCalledWith('plugin:template|list_elements')
  })

  it('rejects with the backend message', async () => {
    vi.mocked(invoke).mockRejectedValue('the application opened no database')
    await expect(listElements()).rejects.toBe('the application opened no database')
  })
})
