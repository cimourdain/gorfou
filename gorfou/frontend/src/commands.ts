/**
 * Typed wrappers of the template's commands (its plugin, in `gorfou/backend/plugin/`), which the
 * frontend calls through Tauri's IPC as `plugin:template|<command>`. The `template:default`
 * permission grants them.
 *
 * Exports `isPortable`, `listElements`, the storage wrappers (`storageLoad`, `storageSave`,
 * `storageDelete`) and the collection wrappers (`collectionGet`, `collectionPut`,
 * `collectionRemove`, `collectionReplace`) with the `Collection` types, and the import and export
 * ones (`elementsExport`, `elementsImport`, `fileWriteText`, `fileReadText`), the password
 * protection ones (`securityStatus`, `securitySetPassword`, `securityChangePassword`,
 * `securityRemovePassword`, `securityUnlock`, `textSeal`, `textIsSealed`, `textOpen`) and the data
 * folder ones (`dataFolder`, `dataFolderRequestMove`, `dataFolderDeletePrevious`,
 * `dataFolderOpen`, `appRestart`) and the background task ones (`tasksState`, `taskRun`,
 * `taskSchedulePut`, `taskScheduleRemove`, `tasksRetentionSet`, `tasksPurge`) with their types, and the log ones (`searchLogs`, `clearLogs`).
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

/** Whether a password is set and whether the data is unlocked. */
export interface SecurityStatus {
  /** A password is set: the persisted data is encrypted. */
  enabled: boolean
  /** The data can be read in this run. */
  unlocked: boolean
}

/**
 * Asks whether a password is set and the data unlocked.
 *
 * @returns the status.
 * @throws when the command fails or its permission is not granted.
 * @example
 * const { enabled, unlocked } = await securityStatus()
 */
export async function securityStatus(): Promise<SecurityStatus> {
  console.debug('[template] Calling the security_status command')
  return invoke<SecurityStatus>('plugin:template|security_status')
}

/**
 * Sets the password and encrypts everything persisted. The password is never logged.
 *
 * @param password - the new password, at least 8 characters.
 * @throws a message when it is too short or already set, or the data can't be rewritten.
 * @example
 * await securitySetPassword('a long password')
 */
export async function securitySetPassword(password: string): Promise<void> {
  console.debug('[template] Calling the security_set_password command')
  return invoke<void>('plugin:template|security_set_password', { password })
}

/**
 * Changes the password; the data itself is not rewritten.
 *
 * @param current - the password now set.
 * @param next - the new one, at least 8 characters.
 * @throws "wrong password" when `current` is wrong; nothing changes.
 * @example
 * await securityChangePassword('old password', 'new password')
 */
export async function securityChangePassword(current: string, next: string): Promise<void> {
  console.debug('[template] Calling the security_change_password command')
  return invoke<void>('plugin:template|security_change_password', { current, new: next })
}

/**
 * Removes the password and decrypts everything persisted.
 *
 * @param current - the password now set.
 * @throws "wrong password" when it is wrong; nothing changes.
 * @example
 * await securityRemovePassword('a long password')
 */
export async function securityRemovePassword(current: string): Promise<void> {
  console.debug('[template] Calling the security_remove_password command')
  return invoke<void>('plugin:template|security_remove_password', { current })
}

/**
 * Unlocks the data with the password, for this run.
 *
 * @param password - the password.
 * @throws "wrong password" when it is wrong: the user can try again.
 * @example
 * await securityUnlock('a long password')
 */
export async function securityUnlock(password: string): Promise<void> {
  console.debug('[template] Calling the security_unlock command')
  return invoke<void>('plugin:template|security_unlock', { password })
}

/**
 * Encrypts a text with a password of its own, for a file to share.
 *
 * @param text - the text.
 * @param password - the password, kept nowhere.
 * @returns the protected text, which the file alone and the password are enough to open.
 * @throws when the password is empty.
 * @example
 * const protectedText = await textSeal('{"a":1}', 'a long password')
 */
export async function textSeal(text: string, password: string): Promise<string> {
  console.debug('[template] Calling the text_seal command')
  return invoke<string>('plugin:template|text_seal', { text, password })
}

/**
 * Says whether a text was protected by `textSeal`.
 *
 * @param text - the text of a file.
 * @returns `true` when it needs a password.
 * @example
 * if (await textIsSealed(text)) askForPassword()
 */
export async function textIsSealed(text: string): Promise<boolean> {
  console.debug('[template] Calling the text_is_sealed command')
  return invoke<boolean>('plugin:template|text_is_sealed', { text })
}

/**
 * Opens a text `textSeal` protected.
 *
 * @param text - the protected text.
 * @param password - the password.
 * @returns the original text.
 * @throws "wrong password", or a message saying the file is damaged or altered.
 * @example
 * const text = await textOpen(protectedText, 'a long password')
 */
export async function textOpen(text: string, password: string): Promise<string> {
  console.debug('[template] Calling the text_open command')
  return invoke<string>('plugin:template|text_open', { text, password })
}

/** Where the data is, as the General settings show it. */
export interface DataFolderInfo {
  /** The folder in use. */
  path: string
  /** The folder the data was moved from, kept until deleted. */
  previous: string | null
  /** Why the last requested move failed, given once. */
  error: string | null
}

/**
 * Asks where the data lives.
 *
 * @returns the folder in use, the former one and the reason a move failed, if any.
 * @throws when the command fails or its permission is not granted.
 * @example
 * const { path } = await dataFolder()
 */
export async function dataFolder(): Promise<DataFolderInfo> {
  console.debug('[template] Calling the data_folder command')
  return invoke<DataFolderInfo>('plugin:template|data_folder')
}

/**
 * Records the wish to move the data to a folder; `appRestart` performs it.
 *
 * @param path - the folder, by its full path.
 * @throws a message when the folder is not usable.
 * @example
 * await dataFolderRequestMove('/home/me/gorfou-data')
 */
export async function dataFolderRequestMove(path: string): Promise<void> {
  console.debug('[template] Calling the data_folder_request_move command')
  return invoke<void>('plugin:template|data_folder_request_move', { path })
}

/**
 * Deletes the folder the data was moved from.
 *
 * @throws a message when there is none or it can't be deleted.
 * @example
 * await dataFolderDeletePrevious()
 */
export async function dataFolderDeletePrevious(): Promise<void> {
  console.debug('[template] Calling the data_folder_delete_previous command')
  return invoke<void>('plugin:template|data_folder_delete_previous')
}

/**
 * Opens the data folder in the file manager.
 *
 * @throws a message when it can't be opened.
 * @example
 * await dataFolderOpen()
 */
export async function dataFolderOpen(): Promise<void> {
  console.debug('[template] Calling the data_folder_open command')
  return invoke<void>('plugin:template|data_folder_open')
}

/**
 * Restarts the application.
 *
 * @example
 * await appRestart()
 */
export async function appRestart(): Promise<void> {
  console.debug('[template] Calling the app_restart command')
  return invoke<void>('plugin:template|app_restart')
}

/** A registered background task. */
export interface TaskInfo {
  /** Its key. */
  key: string
  /** Its name. */
  label: string
  /** Its description. */
  description: string
}

/** One run of a task. */
export interface TaskRun {
  /** Its identifier. */
  id: string
  /** The key of its task. */
  task: string
  /** When it was requested, in milliseconds since the Unix epoch. */
  requested: number
  /** When it started. */
  started: number | null
  /** When it finished. */
  finished: number | null
  /** Where it is. */
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  /** The steps the task reported, in order. */
  steps: string[]
  /** Why it failed. */
  error: string | null
  /** What asked for it: "manual" or "schedule". */
  trigger: string
}

/** How often a schedule runs its task. */
export type TaskFrequency =
  | { kind: 'once'; at: number }
  | { kind: 'every'; every: number; unit: 'minutes' | 'hours' | 'days' | 'weeks' }

/** A task's schedule. */
export interface TaskSchedule {
  /** Its stable identifier. */
  id: string
  /** The key of the task it runs. */
  task: string
  /** How often. */
  frequency: TaskFrequency
  /** When it runs next, in milliseconds since the Unix epoch. */
  nextRun: number
  /** When it was last changed. */
  modified: number
}

/** Everything the tasks pages show. */
export interface TasksSnapshot {
  /** The registered tasks. */
  tasks: TaskInfo[]
  /** The run in progress. */
  running: TaskRun | null
  /** The runs waiting, in order. */
  queued: TaskRun[]
  /** The past runs, newest first. */
  history: TaskRun[]
  /** Every saved schedule. */
  schedules: TaskSchedule[]
  /** How many days a run is kept. */
  retentionDays: number
  /** The saved data can't be read yet: it is locked. */
  locked: boolean
}

/**
 * Reads everything the tasks pages show.
 *
 * @returns the tasks, the run in progress, the queue, the history and the schedules.
 * @throws when the command fails or its permission is not granted.
 * @example
 * const { running, queued } = await tasksState()
 */
export async function tasksState(): Promise<TasksSnapshot> {
  console.debug('[template] Calling the tasks_state command')
  return invoke<TasksSnapshot>('plugin:template|tasks_state')
}

/**
 * Requests a run of a task: it starts at once, or waits behind the running one.
 *
 * @param task - the task's key.
 * @throws a message when the task is unknown or the data is locked.
 * @example
 * await taskRun('quick-task')
 */
export async function taskRun(task: string): Promise<void> {
  console.debug('[template] Calling the task_run command')
  return invoke<void>('plugin:template|task_run', { task })
}

/**
 * Adds a schedule, or replaces the one with the given identifier.
 *
 * @param id - the schedule to replace, or `null` to add one.
 * @param task - the task's key.
 * @param frequency - once at a date, or every N minutes, hours, days or weeks.
 * @throws a message when the frequency is invalid.
 * @example
 * await taskSchedulePut(null, 'quick-task', { kind: 'every', every: 1, unit: 'days' })
 */
export async function taskSchedulePut(
  id: string | null,
  task: string,
  frequency: TaskFrequency
): Promise<void> {
  console.debug('[template] Calling the task_schedule_put command')
  return invoke<void>('plugin:template|task_schedule_put', { id, task, frequency })
}

/**
 * Removes a schedule.
 *
 * @param id - the schedule's identifier.
 * @example
 * await taskScheduleRemove('schedule-1')
 */
export async function taskScheduleRemove(id: string): Promise<void> {
  console.debug('[template] Calling the task_schedule_remove command')
  return invoke<void>('plugin:template|task_schedule_remove', { id })
}

/**
 * Sets how many days the history is kept.
 *
 * @param days - from 1 to 365.
 * @throws a message when the number is out of range.
 * @example
 * await tasksRetentionSet(30)
 */
export async function tasksRetentionSet(days: number): Promise<void> {
  console.debug('[template] Calling the tasks_retention_set command')
  return invoke<void>('plugin:template|tasks_retention_set', { days })
}

/**
 * Removes every past run now.
 *
 * @example
 * await tasksPurge()
 */
export async function tasksPurge(): Promise<void> {
  console.debug('[template] Calling the tasks_purge command')
  return invoke<void>('plugin:template|tasks_purge')
}

/** One stored log record. */
export interface LogEntry {
  /** When it was logged, in milliseconds since the Unix epoch. */
  timestamp: number
  /** Its level: ERROR, WARN, INFO, DEBUG or TRACE. */
  level: string
  /** The module that logged it. */
  target: string
  /** What it says. */
  message: string
}

/**
 * Searches the stored logs.
 *
 * @param pattern - a case-insensitive regular expression on the message; empty: every entry.
 * @param from - the start of the range, in milliseconds since the Unix epoch.
 * @param to - the end of the range.
 * @returns the matching entries, newest first.
 * @throws a message when the expression is invalid.
 * @example
 * const entries = await searchLogs('error', Date.now() - 600_000, Date.now())
 */
export async function searchLogs(pattern: string, from: number, to: number): Promise<LogEntry[]> {
  console.debug('[template] Calling the search_logs command')
  return invoke<LogEntry[]>('plugin:template|search_logs', { pattern, from, to })
}

/**
 * Clears stored logs, for good.
 *
 * @param mode - every entry, or the ones before a date.
 * @returns how many entries were removed.
 * @example
 * await clearLogs({ kind: 'before', at: Date.now() - 86_400_000 })
 */
export async function clearLogs(
  mode: { kind: 'all' } | { kind: 'before'; at: number }
): Promise<number> {
  console.debug('[template] Calling the clear_logs command')
  return invoke<number>('plugin:template|clear_logs', { mode })
}

/** The sync settings (see `sync/settings.rs`). */
export interface SyncSettings {
  /** "sftp", "ftp" or "drive"; `null`: sync is not set up. */
  destination: string | null
  /** The server. */
  host: string
  /** Its port; 0 for the protocol's own. */
  port: number
  /** The user name. */
  username: string
  /** The remote file's path (or name, for Google Drive). */
  path: string
  /** SFTP: "password" or "key". */
  auth: 'password' | 'key'
  /** SFTP: the private key file. */
  keyPath: string
  /** FTP: encrypt the connection. */
  ftpTls: boolean
  /** The remote file is protected with a password. */
  protect: boolean
  /** Automatic sync is paused. */
  paused: boolean
  /** The host keys the user confirmed. */
  knownHosts: { host: string; fingerprint: string }[]
}

/** What a sync run did. */
export interface SyncOutcome {
  /** When it ended, in milliseconds since the Unix epoch. */
  at: number
  /** Whether it worked. */
  ok: boolean
  /** What to tell the user. */
  message: string
  /** The local data changed. */
  changedLocal: boolean
  /** The remote file was written. */
  changedRemote: boolean
  /** How many versions the merge set aside. */
  setAside: number
}

/** A version a merge set aside. */
export interface SyncAside {
  /** Its place in the list. */
  index: number
  /** "presets", "customThemes" or "data". */
  kind: string
  /** What it was called. */
  label: string
  /** "local" or "remote". */
  side: string
  /** Why it was set aside. */
  reason: string
  /** When, in milliseconds since the Unix epoch. */
  when: number
}

/** Everything the Sync page shows. */
export interface SyncStatus {
  /** The settings. */
  settings: SyncSettings
  /** The server's password is set. */
  hasPassword: boolean
  /** The key's passphrase is set. */
  hasKeyPassphrase: boolean
  /** The remote file's password is set. */
  hasFilePassword: boolean
  /** Google access is granted. */
  hasGoogleAccess: boolean
  /** The destinations the application offers. */
  destinations: { id: string; label: string }[]
  /** The last run. */
  last: SyncOutcome | null
  /** The versions set aside. */
  setAside: SyncAside[]
  /** How many copies of the local data are kept. */
  backups: number
  /** A sync is running. */
  running: boolean
  /** The secrets are stored encrypted. */
  secretsEncrypted: boolean
  /** The remote file's default name. */
  fileName: string
  /** The application declares the automatic sync. */
  automatic: boolean
}

/** What testing the connection found. */
export interface SyncTestResult {
  /** It works. */
  ok: boolean
  /** What to tell the user. */
  message: string
  /** The server's key, when the user must confirm it or it changed. */
  hostKey: { fingerprint: string; changed: boolean } | null
}

/**
 * Reads what the Sync page shows.
 *
 * @returns the settings, the offered destinations, the last run and the versions set aside.
 * @throws a message when the application offers no sync.
 * @example
 * const status = await syncState()
 */
export async function syncState(): Promise<SyncStatus> {
  console.debug('[template] Calling the sync_state command')
  return invoke<SyncStatus>('plugin:template|sync_state')
}

/**
 * Saves the sync settings.
 *
 * @param settings - the settings; the confirmed host keys in it are ignored.
 * @throws a message when the destination is not offered or the data can't be written.
 * @example
 * await syncSettingsSet({ ...status.settings, destination: 'ftp' })
 */
export async function syncSettingsSet(settings: SyncSettings): Promise<void> {
  console.debug('[template] Calling the sync_settings_set command')
  return invoke<void>('plugin:template|sync_settings_set', { settings })
}

/**
 * Sets or forgets secrets: a field left out is kept, an empty one is forgotten.
 *
 * @param secrets - the secrets to change.
 * @throws a message when the file's password is too short.
 * @example
 * await syncSecretsSet({ password: 'hunter2 hunter2' })
 */
export async function syncSecretsSet(secrets: {
  password?: string
  keyPassphrase?: string
  filePassword?: string
}): Promise<void> {
  console.debug('[template] Calling the sync_secrets_set command')
  return invoke<void>('plugin:template|sync_secrets_set', secrets)
}

/**
 * Tests the connection to the destination.
 *
 * @returns whether it works, or why not, with the host key to confirm.
 * @example
 * const result = await syncTest()
 */
export async function syncTest(): Promise<SyncTestResult> {
  console.debug('[template] Calling the sync_test command')
  return invoke<SyncTestResult>('plugin:template|sync_test')
}

/**
 * Confirms the SFTP server's host key.
 *
 * @param fingerprint - the fingerprint shown by the test.
 * @example
 * await syncTrustHost('SHA256:abc')
 */
export async function syncTrustHost(fingerprint: string): Promise<void> {
  console.debug('[template] Calling the sync_trust_host command')
  return invoke<void>('plugin:template|sync_trust_host', { fingerprint })
}

/**
 * Syncs now.
 *
 * @returns what the run did.
 * @throws the reason it failed; nothing is changed on either side then.
 * @example
 * const outcome = await syncNow()
 */
export async function syncNow(): Promise<SyncOutcome> {
  console.debug('[template] Calling the sync_now command')
  return invoke<SyncOutcome>('plugin:template|sync_now')
}

/**
 * Restores a version a merge set aside.
 *
 * @param index - its place in the list.
 * @example
 * await syncRestore(0)
 */
export async function syncRestore(index: number): Promise<void> {
  console.debug('[template] Calling the sync_restore command')
  return invoke<void>('plugin:template|sync_restore', { index })
}

/**
 * Forgets a version a merge set aside.
 *
 * @param index - its place in the list.
 * @example
 * await syncDiscard(0)
 */
export async function syncDiscard(index: number): Promise<void> {
  console.debug('[template] Calling the sync_discard command')
  return invoke<void>('plugin:template|sync_discard', { index })
}

/**
 * Starts the Google sign-in.
 *
 * @returns the address to open in the browser; the access is saved when the user finishes there.
 * @throws a message when the application has no Google client.
 * @example
 * const url = await syncGoogleSignIn()
 */
export async function syncGoogleSignIn(): Promise<string> {
  console.debug('[template] Calling the sync_google_sign_in command')
  return invoke<string>('plugin:template|sync_google_sign_in')
}

/**
 * Forgets the Google access.
 *
 * @example
 * await syncGoogleSignOut()
 */
export async function syncGoogleSignOut(): Promise<void> {
  console.debug('[template] Calling the sync_google_sign_out command')
  return invoke<void>('plugin:template|sync_google_sign_out')
}

/**
 * Tells whether the application can download an update and replace itself.
 *
 * @returns `true` on a desktop build that can (an installed one, an AppImage or a `.app` in a
 *   writable folder); `false` for Android, the portable Windows version and a development build.
 * @example
 * if (await updatesCanInstall()) console.info('Updates can be installed here')
 */
export async function updatesCanInstall(): Promise<boolean> {
  console.debug('[template] Calling the updates_can_install command')
  return invoke<boolean>('plugin:template|updates_can_install')
}
