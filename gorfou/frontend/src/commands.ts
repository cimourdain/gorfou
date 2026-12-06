/**
 * Typed wrappers of the template's commands (its plugin, in `gorfou/backend/plugin/`), which the
 * frontend calls through Tauri's IPC as `plugin:template|<command>`. The `template:default`
 * permission grants them.
 *
 * Exports `isPortable`, `listElements`, the storage wrappers (`storageLoad`, `storageSave`,
 * `storageDelete`) and the collection wrappers (`collectionGet`, `collectionPut`,
 * `collectionRemove`, `collectionReplace`) with the `Collection` types, and the import and export
 * ones (`elementsExport`, `elementsImport`, `fileWriteText`, `fileReadText`).
 */
import { invoke } from '@tauri-apps/api/core'
import type { ListElement } from './list/definition'

/**
 * Asks the backend whether the application runs from the Windows portable archive, which doesn't
 * update itself: the application then offers to see the release instead of installing an update.
 *
 * @returns `true` for the portable form, `false` for an installed one.
 * @throws when the command fails or its permission is not granted.
 * @example
 * if (await isPortable()) console.info('Portable: updates are made by hand')
 */
export async function isPortable(): Promise<boolean> {
  console.debug('[template] Calling the is_portable command')
  return invoke<boolean>('plugin:template|is_portable')
}

/**
 * Reads the elements of the application's database.
 *
 * @returns every element. The data is the user's: it is not logged.
 * @throws when the application opened no database, it can't be read or the permission is not
 * granted.
 * @example
 * const elements = await listElements()
 */
export async function listElements(): Promise<ListElement[]> {
  console.debug('[template] Calling the list_elements command')
  return invoke<ListElement[]>('plugin:template|list_elements')
}

/** An item of a collection, as the backend keeps it. */
export interface CollectionItem {
  /** Its stable identifier. */
  id: string
  /** When it was last put, in milliseconds since the Unix epoch. */
  modified: number
  /** Its content. */
  data: unknown
}

/** A saved collection: its items and the record of its deletions. */
export interface Collection {
  /** The items. */
  items: CollectionItem[]
  /** The removed items, for Story SYN's merge. */
  deletions: { id: string; deleted: number }[]
}

/**
 * Loads a named item saved by the template's storage.
 *
 * @param name - lowercase letters, digits and dashes.
 * @returns the item, or `null` when it was never saved.
 * @throws when the name is invalid, the item is damaged or the data folder is unavailable.
 * @example
 * const theme = await storageLoad('theme')
 */
export async function storageLoad(name: string): Promise<unknown> {
  console.debug('[template] Calling the storage_load command')
  return invoke<unknown>('plugin:template|storage_load', { name })
}

/**
 * Saves a named item, replacing the former content.
 *
 * @param name - lowercase letters, digits and dashes.
 * @param value - the JSON to save.
 * @throws when the name is invalid or the data folder is unavailable.
 * @example
 * await storageSave('theme', { name: 'dark' })
 */
export async function storageSave(name: string, value: unknown): Promise<void> {
  console.debug('[template] Calling the storage_save command')
  return invoke<void>('plugin:template|storage_save', { name, value })
}

/**
 * Deletes a named item.
 *
 * @param name - lowercase letters, digits and dashes.
 * @throws when the name is invalid or the data folder is unavailable.
 * @example
 * await storageDelete('theme')
 */
export async function storageDelete(name: string): Promise<void> {
  console.debug('[template] Calling the storage_delete command')
  return invoke<void>('plugin:template|storage_delete', { name })
}

/**
 * Gets a saved collection; one never saved is empty.
 *
 * @param name - the collection's name.
 * @returns its items and deletion records.
 * @throws when the name is invalid, the file is damaged or the data folder is unavailable.
 * @example
 * const { items } = await collectionGet('presets')
 */
export async function collectionGet(name: string): Promise<Collection> {
  console.debug('[template] Calling the collection_get command')
  return invoke<Collection>('plugin:template|collection_get', { name })
}

/**
 * Adds or replaces an item of a collection.
 *
 * @param name - the collection's name.
 * @param id - the item's identifier.
 * @param data - its content.
 * @throws when the name is invalid or the data folder is unavailable.
 * @example
 * await collectionPut('presets', 'recent', { name: 'Recent' })
 */
export async function collectionPut(name: string, id: string, data: unknown): Promise<void> {
  console.debug('[template] Calling the collection_put command')
  return invoke<void>('plugin:template|collection_put', { name, id, data })
}

/**
 * Removes an item of a collection, recording the deletion.
 *
 * @param name - the collection's name.
 * @param id - the item's identifier.
 * @throws when the name is invalid or the data folder is unavailable.
 * @example
 * await collectionRemove('presets', 'recent')
 */
export async function collectionRemove(name: string, id: string): Promise<void> {
  console.debug('[template] Calling the collection_remove command')
  return invoke<void>('plugin:template|collection_remove', { name, id })
}

/** What the database holds: the elements and the records of the deleted ones. */
export interface ElementsSnapshot {
  /** The elements, each with its identifier, title, values and modification date. */
  elements: ListElement[]
  /** The deleted elements, for Story SYN's merge. */
  deletions: { id: string; deleted: number }[]
}

/**
 * Replaces a whole collection, keeping the identifiers and dates it holds.
 *
 * @param name - the collection's name.
 * @param collection - its items and deletion records.
 * @throws when the name is invalid or the data folder is unavailable.
 * @example
 * await collectionReplace('presets', { items: [], deletions: [] })
 */
export async function collectionReplace(name: string, collection: Collection): Promise<void> {
  console.debug('[template] Calling the collection_replace command')
  return invoke<void>('plugin:template|collection_replace', { name, collection })
}

/**
 * Reads everything the application's database holds.
 *
 * @returns its elements and deletion records.
 * @throws when the application opened no database or it can't be read.
 * @example
 * const { elements } = await elementsExport()
 */
export async function elementsExport(): Promise<ElementsSnapshot> {
  console.debug('[template] Calling the elements_export command')
  return invoke<ElementsSnapshot>('plugin:template|elements_export')
}

/**
 * Replaces everything the database holds with a snapshot, after checking it against the
 * application's structure.
 *
 * @param snapshot - the elements and deletion records to hold from now on.
 * @param dryRun - only check the snapshot: nothing changes.
 * @throws with the reason when an element doesn't match the structure or the database can't be
 * written; it then keeps its former content.
 * @example
 * await elementsImport(snapshot, true) // checks only
 */
export async function elementsImport(snapshot: ElementsSnapshot, dryRun = false): Promise<void> {
  console.debug('[template] Calling the elements_import command')
  return invoke<void>('plugin:template|elements_import', { snapshot, dryRun })
}

/**
 * Writes a text file the user chose with a save dialog.
 *
 * @param path - the file, replaced when it exists.
 * @param contents - the text.
 * @throws when the file can't be written.
 * @example
 * await fileWriteText('/home/me/export.json', '{}')
 */
export async function fileWriteText(path: string, contents: string): Promise<void> {
  console.debug('[template] Calling the file_write_text command')
  return invoke<void>('plugin:template|file_write_text', { path, contents })
}

/**
 * Reads a text file the user chose with an open dialog.
 *
 * @param path - the file.
 * @returns its text.
 * @throws when the file can't be read or is larger than 64 MiB.
 * @example
 * const text = await fileReadText('/home/me/export.json')
 */
export async function fileReadText(path: string): Promise<string> {
  console.debug('[template] Calling the file_read_text command')
  return invoke<string>('plugin:template|file_read_text', { path })
}
