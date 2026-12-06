/**
 * The updates as the frontend sees them: whether a newer release is known, what changed since the
 * running version, and the actions on it.
 *
 * - **Check:** where the application can replace itself (see the `updates_can_install` command), the
 *   check reads the updater's signed manifest; elsewhere (Android, the portable version, a
 *   development build) it reads the GitHub Releases. Either way the releases newer than the running
 *   version are listed with their notes. It runs at start, then every six hours; a failed automatic
 *   check is silent, only a manual one reports its failure.
 * - **Act:** "Update and restart" downloads and installs the update, then restarts the application;
 *   "See the release" opens its page in the browser.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `UpdateStore` and `UpdateStatus` types, `createUpdateStore`, `UPDATE_STORE`,
 * `useUpdateStore` and `CHECK_INTERVAL`.
 */
import { inject, ref, type InjectionKey, type Ref } from 'vue'
import { getVersion } from '@tauri-apps/api/app'
import { openUrl } from '@tauri-apps/plugin-opener'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { appRestart, updatesCanInstall } from './commands'
import { fetchReleases, releasesUrl, type Release } from './updates'

/** How often the application checks while it stays open: six hours. */
export const CHECK_INTERVAL = 6 * 60 * 60 * 1000

/** Where the check is. */
export type UpdateStatus = 'idle' | 'checking' | 'available' | 'current' | 'error' | 'installing'

/** The updates' state and the actions on it. */
export interface UpdateStore {
  /** The running version, empty until known. */
  version: Ref<string>
  /** Where the check is. */
  status: Ref<UpdateStatus>
  /** The newest release newer than the running version, if one is known. */
  latest: Ref<Release | null>
  /** Every release newer than the running version, newest first. */
  releases: Ref<Release[]>
  /** The application can install the update itself. */
  canInstall: Ref<boolean>
  /** Why the last manual check or the install failed. */
  error: Ref<string>
  /** When the last check ended, in milliseconds since the Unix epoch; `null` before any. */
  checkedAt: Ref<number | null>
  /** Checks now: a failed `silent` check shows nothing. */
  check(silent?: boolean): Promise<void>
  /** Downloads and installs the update, then restarts. */
  install(): Promise<void>
  /** Opens the release's page, the latest one when none is given. */
  seeRelease(release?: Release): Promise<void>
  /** Checks now and again every `CHECK_INTERVAL`, once. */
  start(): Promise<void>
}

/**
 * Creates the store.
 *
 * @param repository - the repository's path, `owner/name`, whose releases are read.
 * @returns the store, which checks nothing until `check` or `start` is called.
 * @example
 * const updates = createUpdateStore('cimourdain/gorfou')
 * await updates.start()
 */
export function createUpdateStore(repository: string): UpdateStore {
  const version = ref('')
  const status = ref<UpdateStatus>('idle')
  const latest = ref<Release | null>(null)
  const releases = ref<Release[]>([])
  const canInstall = ref(false)
  const error = ref('')
  const checkedAt = ref<number | null>(null)
  let pending: Update | null = null
  let started = false

  /**
   * Checks for a newer release.
   *
   * @param silent - a failure is only logged.
   * @example
   * await updates.check(true)
   */
  async function runCheck(silent = false): Promise<void> {
    if (status.value === 'checking' || status.value === 'installing') return
    const before = status.value
    status.value = 'checking'
    error.value = ''
    try {
      if (!version.value) version.value = await getVersion()
      canInstall.value = await updatesCanInstall().catch(() => false)
      pending = canInstall.value ? await check() : null
      // The notes of every release since this version come from GitHub, whichever way the update is found.
      let newer: Release[] = []
      try {
        newer = await fetchReleases(repository, version.value)
      } catch (reason) {
        if (!pending) throw reason
        console.warn('[template] The release notes could not be read:', reason)
      }
      if (pending && !newer.some((r) => r.version === pending?.version)) {
        newer.unshift({
          version: pending.version,
          notes: pending.body ?? '',
          url: `${releasesUrl(repository)}/tag/v${pending.version}`,
          date: pending.date ?? ''
        })
      }
      releases.value = newer
      latest.value = newer[0] ?? null
      status.value = latest.value ? 'available' : 'current'
      checkedAt.value = Date.now()
      console.info(`[template] Update check: ${latest.value ? `${latest.value.version} is available` : 'up to date'}`)
    } catch (reason) {
      console.warn('[template] The update check failed:', reason)
      if (silent) {
        status.value = before
      } else {
        status.value = 'error'
        error.value = String(reason instanceof Error ? reason.message : reason)
      }
    }
  }

  return {
    version,
    status,
    latest,
    releases,
    canInstall,
    error,
    checkedAt,
    check: runCheck,
    async install() {
      if (!pending) return
      status.value = 'installing'
      error.value = ''
      try {
        console.info('[template] Installing the update')
        await pending.downloadAndInstall()
        await appRestart()
      } catch (reason) {
        console.error('[template] The update could not be installed:', reason)
        status.value = 'error'
        error.value = String(reason instanceof Error ? reason.message : reason)
      }
    },
    async seeRelease(release) {
      const target = release ?? latest.value
      await openUrl(target?.url || releasesUrl(repository))
    },
    async start() {
      if (started) return
      started = true
      await runCheck(true)
      setInterval(() => void runCheck(true), CHECK_INTERVAL)
    }
  }
}

/** The key the store is provided under. */
export const UPDATE_STORE: InjectionKey<UpdateStore> = Symbol('update-store')

/**
 * Gets the store the application provides.
 *
 * @returns the store, or `null` outside the application.
 * @example
 * const updates = useUpdateStore()
 */
export function useUpdateStore(): UpdateStore | null {
  return inject(UPDATE_STORE, null)
}
