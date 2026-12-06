/**
 * Tests of the export file: its name, its content (no secret, only the chosen parts), the reading
 * and refusal of a file, and the round trip of an export and an import over an in-memory backend,
 * with the parts on and off, a former version, a failure that puts everything back. Exports
 * nothing.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Collection, ElementsSnapshot } from './commands'
import {
  applyImport,
  buildExport,
  EXPORT_FORMAT_VERSION,
  exportFileName,
  gatherExport,
  parseExport,
  type ExportParts
} from './exchange'

/** The in-memory backend the mocked commands read and write. */
const backend = {
  collections: new Map<string, Collection>(),
  items: new Map<string, unknown>(),
  data: { elements: [], deletions: [] } as ElementsSnapshot,
  failOn: '' as string
}

vi.mock('./commands', () => ({
  collectionGet: vi.fn(async (name: string) =>
    structuredClone(backend.collections.get(name) ?? { items: [], deletions: [] })
  ),
  collectionReplace: vi.fn(async (name: string, collection: Collection) => {
    if (backend.failOn === name) throw new Error(`cannot write ${name}`)
    backend.collections.set(name, structuredClone(collection))
  }),
  storageLoad: vi.fn(async (name: string) => structuredClone(backend.items.get(name) ?? null)),
  storageSave: vi.fn(async (name: string, value: unknown) => {
    if (backend.failOn === name) throw new Error(`cannot write ${name}`)
    backend.items.set(name, structuredClone(value))
  }),
  storageDelete: vi.fn(async (name: string) => void backend.items.delete(name)),
  elementsExport: vi.fn(async () => structuredClone(backend.data)),
  elementsImport: vi.fn(async (snapshot: ElementsSnapshot, dryRun: boolean) => {
    if (snapshot.elements.some((e) => e.title === 'invalid')) throw new Error('does not match')
    if (!dryRun) backend.data = structuredClone(snapshot)
  })
}))

const ALL: ExportParts = { presets: true, customThemes: true, settings: true, data: true }
const NONE: ExportParts = { presets: false, customThemes: false, settings: false, data: false }

/**
 * Fills the backend with made-up content.
 *
 * @example
 * fill()
 */
function fill(): void {
  backend.collections.set('presets', {
    items: [{ id: 'one', modified: 5, data: { name: 'One', state: { search: '' } } }],
    deletions: [{ id: 'old', deleted: 4 }]
  })
  backend.collections.set('custom-themes', {
    items: [
      {
        id: 'mine',
        modified: 6,
        data: { name: 'Mine', scheme: 'dark', tokens: { '--color-accent': '#ff0000' } }
      }
    ],
    deletions: []
  })
  backend.items.set('theme', { selectedTheme: 'mine' })
  backend.data = {
    elements: [{ id: 'e1', title: 'Garden', values: { size: 1 }, modified: 9 }],
    deletions: [{ id: 'e0', deleted: 8 }]
  }
}

beforeEach(() => {
  backend.collections.clear()
  backend.items.clear()
  backend.data = { elements: [], deletions: [] }
  backend.failOn = ''
})

describe('exportFileName', () => {
  it('has the package name, the date and the time, so that exports differ', () => {
    expect(exportFileName(new Date(2026, 11, 6, 17, 45, 1), 'gorfou')).toBe(
      'gorfou-settings-20261206-174501.json'
    )
    expect(exportFileName(new Date(2026, 11, 6, 17, 45, 2), 'gorfou')).not.toBe(
      exportFileName(new Date(2026, 11, 6, 17, 45, 1), 'gorfou')
    )
  })
})

describe('buildExport', () => {
  it('is versioned and holds only the parts it was given', () => {
    const file = buildExport({ presets: { items: [], deletions: [] } }, new Date(0), 'gorfou')
    expect(file).toEqual({
      formatVersion: EXPORT_FORMAT_VERSION,
      app: 'gorfou',
      exportedAt: '1970-01-01T00:00:00.000Z',
      presets: { items: [], deletions: [] }
    })
  })

  it('never carries anything but the known parts, so no secret can slip in', async () => {
    fill()
    backend.items.set('secret', { password: 'hunter2' })
    const file = await gatherExport(ALL)
    expect(Object.keys(file).sort()).toEqual([
      'app',
      'customThemes',
      'data',
      'exportedAt',
      'formatVersion',
      'presets',
      'settings'
    ])
    expect(JSON.stringify(file)).not.toContain('hunter2')
    const leaky = buildExport({ settings: { selectedTheme: 'a', password: 'x' } as never })
    expect(JSON.stringify(leaky)).not.toContain('password')
  })
})

describe('parseExport', () => {
  const valid = () =>
    JSON.stringify(buildExport({ presets: { items: [], deletions: [] } }, new Date(), 'gorfou'))

  it('accepts an export, and a file of the former format version', () => {
    expect(parseExport(valid(), 'gorfou').ok).toBe(true)
    const v1 = JSON.stringify({
      formatVersion: 1,
      app: 'gorfou',
      exportedAt: '',
      presets: { items: [], deletions: [] }
    })
    expect(parseExport(v1, 'gorfou').ok).toBe(true)
  })

  it('refuses a file whole, with the reason', () => {
    const reason = (text: string) => {
      const parsed = parseExport(text, 'gorfou')
      return parsed.ok ? '' : parsed.reason
    }
    expect(reason('nope')).toContain('not valid JSON')
    expect(reason('[]')).toContain('not an export of this application')
    expect(reason(JSON.stringify({ formatVersion: 2, app: 'other' }))).toContain('"other"')
    expect(reason(JSON.stringify({ formatVersion: 9, app: 'gorfou' }))).toContain('version 9')
    expect(
      reason(
        JSON.stringify({
          formatVersion: 2,
          app: 'gorfou',
          presets: { items: [{ id: 'a', modified: 1, data: {} }], deletions: [] }
        })
      )
    ).toContain('presets')
    expect(
      reason(
        JSON.stringify({
          formatVersion: 2,
          app: 'gorfou',
          customThemes: { items: [], deletions: 'x' }
        })
      )
    ).toContain('custom themes')
    expect(
      reason(JSON.stringify({ formatVersion: 2, app: 'gorfou', settings: { selectedTheme: 3 } }))
    ).toContain('settings')
    expect(
      reason(
        JSON.stringify({ formatVersion: 2, app: 'gorfou', data: { elements: [{}], deletions: [] } })
      )
    ).toContain('data')
  })
})

describe('the round trip', () => {
  /**
   * Exports, resets the backend, imports the same file, and exports again.
   *
   * @param parts - the parts on.
   * @returns the first and the second export.
   * @example
   * const [before, after] = await roundTrip(ALL)
   */
  async function roundTrip(parts: ExportParts) {
    fill()
    const before = await gatherExport(parts, new Date(0))
    backend.collections.clear()
    backend.items.clear()
    backend.data = { elements: [], deletions: [] }
    const parsed = parseExport(JSON.stringify(before))
    if (!parsed.ok) throw new Error(parsed.reason)
    await applyImport(parsed.file, parts)
    return [before, await gatherExport(parts, new Date(0))] as const
  }

  it('gives the same presets, themes, settings and data back with the parts on', async () => {
    const [before, after] = await roundTrip(ALL)
    expect(after).toEqual(before)
    expect(backend.data.elements[0].modified).toBe(9) // the dates are kept
  })

  it('exports and imports nothing with the parts off', async () => {
    const [before, after] = await roundTrip(NONE)
    expect(Object.keys(before)).toEqual(['formatVersion', 'app', 'exportedAt'])
    expect(after).toEqual(before)
    expect(backend.collections.size).toBe(0)
    expect(backend.data.elements).toEqual([])
  })

  it('imports only the parts both in the file and chosen', async () => {
    fill()
    const file = await gatherExport(ALL, new Date(0))
    backend.collections.set('presets', { items: [], deletions: [] })
    backend.data = { elements: [], deletions: [] }
    const done = await applyImport(file, { ...NONE, presets: true })
    expect(done).toEqual({ ...NONE, presets: true })
    expect(backend.collections.get('presets')?.items).toHaveLength(1)
    expect(backend.data.elements).toEqual([])
    const without = buildExport({ presets: file.presets }, new Date(0))
    expect(await applyImport(without, ALL)).toEqual({ ...NONE, presets: true })
  })

  it('refuses data that does not match, changing nothing', async () => {
    fill()
    const file = await gatherExport(ALL, new Date(0))
    file.data = {
      elements: [{ id: 'x', title: 'invalid', values: {}, modified: 1 }],
      deletions: []
    }
    backend.collections.set('presets', { items: [], deletions: [] })
    await expect(applyImport(file, ALL)).rejects.toThrow('does not match')
    expect(backend.data.elements[0].id).toBe('e1')
    expect(backend.collections.get('presets')?.items).toEqual([])
  })

  it('puts everything back when a step fails midway', async () => {
    fill()
    const file = await gatherExport(ALL, new Date(0))
    file.data = { elements: [{ id: 'n', title: 'New', values: {}, modified: 1 }], deletions: [] }
    file.presets = { items: [], deletions: [] }
    backend.failOn = 'custom-themes'
    await expect(applyImport(file, ALL)).rejects.toThrow('cannot write custom-themes')
    expect(backend.data.elements[0].id).toBe('e1')
    expect(backend.collections.get('presets')?.items).toHaveLength(1)
  })
})
