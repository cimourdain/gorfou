/**
 * Typed wrappers of the template's commands (its plugin, in `gorfou/backend/plugin/`), which the
 * frontend calls through Tauri's IPC as `plugin:template|<command>`. The `template:default`
 * permission grants them.
 *
 * Exports `isPortable`.
 */
import { invoke } from '@tauri-apps/api/core'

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
