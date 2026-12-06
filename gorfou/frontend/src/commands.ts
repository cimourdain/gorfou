/**
 * Typed wrappers of the template's commands (its plugin, in `gorfou/backend/plugin/`), which the
 * frontend calls through Tauri's IPC as `plugin:template|<command>`. The `template:default`
 * permission grants them.
 *
 * Exports `isPortable` and `listElements`.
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
