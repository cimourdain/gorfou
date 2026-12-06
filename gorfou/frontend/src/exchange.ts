/**
 * The Settings' export file and what reads and writes it. An export is a JSON file with a
 * `formatVersion` (2 today; 1, which held presets and custom themes only, is still imported), the
 * name of the application that made it and the chosen parts: the List `presets`, the `customThemes`,
 * the `settings` (the selected theme) and the application's `data` (its elements and deletion
 * records). Only these parts are ever written: no secret, no password and no path of this computer.
 * Each item keeps its identifier and modification date, which Story SYN's merge needs.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `ExportFile`, `ExportParts` and `ParsedExport` types, `EXPORT_FORMAT_VERSION`,
 * `exportFileName`, `buildExport`, `parseExport`, `gatherExport` and `applyImport`.
 */
import identity from '../../../app.identity.json' with { type: 'json' }
import {
  collectionGet,
  collectionReplace,
  elementsExport,
  elementsImport,
  storageDelete,
  storageLoad,
  storageSave,
  type Collection,
  type ElementsSnapshot
} from './commands'

/** The version this template writes. */
export const EXPORT_FORMAT_VERSION = 2

/** The versions it reads. */
const READABLE_VERSIONS = [1, 2]

/** The collections the export holds, and the storage item of the settings. */
const PRESETS = 'presets'
const THEMES = 'custom-themes'
const SETTINGS_ITEM = 'theme'

/** The settings an export holds. */
export interface ExportSettings {
  /** The identifier of the theme in use. */
  selectedTheme?: string
}

/** An export file. */
export interface ExportFile {
  /** The version of the file's format. */
  formatVersion: number
  /** The package name of the application that made it. */
  app: string
  /** When it was made, as an ISO 8601 date. */
  exportedAt: string
  /** The List presets. */
  presets?: Collection
  /** The custom themes. */
  customThemes?: Collection
  /** The settings. */
  settings?: ExportSettings
  /** The application's elements and deletion records. */
  data?: ElementsSnapshot
}

/** The parts of an export, each on or off. */
export interface ExportParts {
  /** The List presets. */
  presets: boolean
  /** The custom themes. */
  customThemes: boolean
  /** The settings. */
  settings: boolean
  /** The application's data. */
  data: boolean
}

/** What reading a file gives: the file, or the reason it is refused. */
export type ParsedExport = { ok: true; file: ExportFile } | { ok: false; reason: string }

/**
 * Names the export file: the package name, `settings`, then the date and the time, so that repeated
 * exports don't overwrite each other.
 *
 * @param now - the moment of the export.
 * @param packageName - the application's package name.
 * @returns for instance `gorfou-settings-20261206-174501.json`.
 * @example
 * exportFileName(new Date(2026, 11, 6, 17, 45, 1)) // 'gorfou-settings-20261206-174501.json'
 */
export function exportFileName(now: Date, packageName: string = identity.packageName): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`
  return `${packageName}-settings-${date}-${time}.json`
}

/**
 * Builds an export file from the parts read.
 *
 * @param parts - what was read, by part; a part left out is not exported.
 * @param now - the moment of the export.
 * @returns the file, of this template's format version.
 * @example
 * buildExport({ presets: { items: [], deletions: [] } }, new Date())
 */
export function buildExport(
  parts: Partial<Pick<ExportFile, 'presets' | 'customThemes' | 'settings' | 'data'>>,
  now: Date = new Date(),
  app: string = identity.packageName
): ExportFile {
  const file: ExportFile = {
    formatVersion: EXPORT_FORMAT_VERSION,
    app,
    exportedAt: now.toISOString()
  }
  // Only the known parts are copied, whatever the object holds.
  if (parts.presets) file.presets = parts.presets
  if (parts.customThemes) file.customThemes = parts.customThemes
  if (parts.settings) file.settings = { selectedTheme: parts.settings.selectedTheme }
  if (parts.data) file.data = parts.data
  return file
}

/**
 * Tells whether a value is a plain object.
 *
 * @param value - what to test.
 * @returns `true` for an object that is neither `null` nor an array.
 * @example
 * isObject({}) // true
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Checks a collection part.
 *
 * @param value - the part.
 * @param item - checks the content of an item, giving the problem or `null`.
 * @returns the problem, or `null` when the part is valid.
 * @example
 * checkCollection({ items: [], deletions: [] }, () => null) // null
 */
function checkCollection(value: unknown, item: (data: unknown) => string | null): string | null {
  if (!isObject(value) || !Array.isArray(value.items) || !Array.isArray(value.deletions)) {
    return 'it is not a collection of items and deletions'
  }
  for (const entry of value.items) {
    if (!isObject(entry) || typeof entry.id !== 'string' || typeof entry.modified !== 'number') {
      return 'an item has no identifier or modification date'
    }
    const problem = item(entry.data)
    if (problem) return `the item "${entry.id}" is invalid: ${problem}`
  }
  for (const entry of value.deletions) {
    if (!isObject(entry) || typeof entry.id !== 'string' || typeof entry.deleted !== 'number') {
      return 'a deletion record has no identifier or date'
    }
  }
  return null
}

/**
 * Reads and validates the text of an export file.
 *
 * @param text - the file's content.
 * @param app - the package name of this application, which the file must name.
 * @returns the file, or why it is refused whole: not JSON, not an export of this application, an
 * unknown format version, or a part that is invalid. Nothing is changed by reading.
 * @example
 * parseExport('{"formatVersion":2,"app":"gorfou","exportedAt":""}')
 */
export function parseExport(text: string, app: string = identity.packageName): ParsedExport {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'The file is not valid JSON.' }
  }
  if (
    !isObject(value) ||
    typeof value.app !== 'string' ||
    typeof value.formatVersion !== 'number'
  ) {
    return { ok: false, reason: 'The file is not an export of this application.' }
  }
  if (value.app !== app) {
    return { ok: false, reason: `The file is an export of "${value.app}", not of "${app}".` }
  }
  if (!READABLE_VERSIONS.includes(value.formatVersion)) {
    return {
      ok: false,
      reason: `The file's format version ${value.formatVersion} is not known: this application reads versions ${READABLE_VERSIONS.join(' and ')}.`
    }
  }
  const problems: [string, string | null][] = []
  if (value.presets !== undefined) {
    problems.push([
      'presets',
      checkCollection(value.presets, (data) =>
        isObject(data) && typeof data.name === 'string' && isObject(data.state)
          ? null
          : 'a preset has no name or state'
      )
    ])
  }
  if (value.customThemes !== undefined) {
    problems.push([
      'custom themes',
      checkCollection(value.customThemes, (data) =>
        isObject(data) &&
        typeof data.name === 'string' &&
        (data.scheme === 'light' || data.scheme === 'dark') &&
        isObject(data.tokens)
          ? null
          : 'a theme has no name, scheme or tokens'
      )
    ])
  }
  if (value.settings !== undefined) {
    const ok =
      isObject(value.settings) &&
      (value.settings.selectedTheme === undefined ||
        typeof value.settings.selectedTheme === 'string')
    problems.push(['settings', ok ? null : 'the selected theme is not a name'])
  }
  if (value.data !== undefined) {
    const data = value.data
    const ok =
      isObject(data) &&
      Array.isArray(data.elements) &&
      Array.isArray(data.deletions) &&
      data.elements.every(
        (e) => isObject(e) && typeof e.id === 'string' && typeof e.title === 'string'
      )
    problems.push(['data', ok ? null : 'its elements or deletions are malformed'])
  }
  for (const [part, problem] of problems) {
    if (problem) return { ok: false, reason: `The ${part} of the file are invalid: ${problem}.` }
  }
  return { ok: true, file: value as unknown as ExportFile }
}

/**
 * Reads the chosen parts from the storage.
 *
 * @param parts - which parts to read.
 * @returns the export file, of this template's format version.
 * @throws when a part can't be read, such as the data when the application has no database.
 * @example
 * const file = await gatherExport({ presets: true, customThemes: true, settings: false, data: false })
 */
export async function gatherExport(
  parts: ExportParts,
  now: Date = new Date()
): Promise<ExportFile> {
  console.debug('[template] Gathering the export')
  const read: Parameters<typeof buildExport>[0] = {}
  if (parts.presets) read.presets = await collectionGet(PRESETS)
  if (parts.customThemes) read.customThemes = await collectionGet(THEMES)
  if (parts.settings) {
    const saved = (await storageLoad(SETTINGS_ITEM)) as ExportSettings | null
    read.settings = { selectedTheme: saved?.selectedTheme }
  }
  if (parts.data) read.data = await elementsExport()
  return buildExport(read, now)
}

/**
 * Replaces the current parts with the file's. Everything is checked first (the data against the
 * application's structure), and a failure while writing puts back what was changed, so that a
 * failed import leaves everything as it was.
 *
 * @param file - a file `parseExport` accepted.
 * @param parts - the parts to import; one the file doesn't hold is ignored.
 * @returns the parts that were replaced.
 * @throws with the reason when the data doesn't match the structure or a part can't be written;
 * nothing has changed then.
 * @example
 * await applyImport(file, { presets: true, customThemes: true, settings: true, data: true })
 */
export async function applyImport(file: ExportFile, parts: ExportParts): Promise<ExportParts> {
  const done: ExportParts = { presets: false, customThemes: false, settings: false, data: false }
  const wantData = parts.data && file.data !== undefined
  if (wantData) await elementsImport(file.data!, true)
  // What is there now, to put back if a step fails.
  const former = {
    data: wantData ? await elementsExport() : null,
    presets: parts.presets && file.presets ? await collectionGet(PRESETS) : null,
    themes: parts.customThemes && file.customThemes ? await collectionGet(THEMES) : null,
    settings:
      parts.settings && file.settings !== undefined ? await storageLoad(SETTINGS_ITEM) : undefined
  }
  console.info('[template] Importing')
  try {
    if (wantData) {
      await elementsImport(file.data!)
      done.data = true
    }
    if (former.presets) {
      await collectionReplace(PRESETS, file.presets!)
      done.presets = true
    }
    if (former.themes) {
      await collectionReplace(THEMES, file.customThemes!)
      done.customThemes = true
    }
    if (former.settings !== undefined) {
      await storageSave(SETTINGS_ITEM, { selectedTheme: file.settings!.selectedTheme })
      done.settings = true
    }
  } catch (error) {
    console.error('[template] The import failed, putting back what it changed:', error)
    if (done.data && former.data) await elementsImport(former.data).catch(() => undefined)
    if (done.presets && former.presets)
      await collectionReplace(PRESETS, former.presets).catch(() => undefined)
    if (done.customThemes && former.themes)
      await collectionReplace(THEMES, former.themes).catch(() => undefined)
    if (done.settings) {
      const back = former.settings
      await (back === null ? storageDelete(SETTINGS_ITEM) : storageSave(SETTINGS_ITEM, back)).catch(
        () => undefined
      )
    }
    throw error
  }
  return done
}
