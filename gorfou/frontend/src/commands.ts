/**
 * Typed wrappers of the template's commands (its plugin, in `gorfou/backend/plugin/`), which the
 * frontend calls through Tauri's IPC as `plugin:template|<command>`. The `template:default`
 * permission grants them.
 *
 * Exports `isPortable`, `listElements`, the storage wrappers (`storageLoad`, `storageSave`,
 * `storageDelete`) and the collection wrappers (`collectionGet`, `collectionPut`,
 * `collectionRemove`) with the `Collection` types.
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
