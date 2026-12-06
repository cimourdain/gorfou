/**
 * The sync as the frontend sees it: the last status of the backend's sync service (settings, last
 * run, versions set aside), kept up to date by its `template-sync-changed` event, so that a run in
 * progress or an automatic one shows without a reload. A failed run is also announced by a
 * notification, **once**: the same message is not announced again until a run works or the message
 * changes. No permission is asked for here (Settings → Notifications does that): without it, nothing
 * is shown.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `SyncStore` type, `createSyncStore`, `SYNC_STORE` and `useSyncStore`.
 */
import { inject, ref, type InjectionKey, type Ref } from 'vue'
import { listen } from '@tauri-apps/api/event'
import { isPermissionGranted, sendNotification } from '@tauri-apps/plugin-notification'
import identity from '../../../app.identity.json' with { type: 'json' }
import { syncState, type SyncStatus } from './commands'

/** The name of the event the backend emits after every change. */
const EVENT = 'template-sync-changed'

/** The sync's state and what keeps it current. */
export interface SyncStore {
  /** The last status, `null` until the first answer or when the application offers no sync. */
  status: Ref<SyncStatus | null>
  /** Why the state could not be read, if it could not. */
  error: Ref<string>
  /** Reads the state again. */
  refresh(): Promise<void>
  /** Reads the state and starts listening to the service's event (once). */
  start(): Promise<void>
}

/**
 * Creates the store.
 *
 * @returns the store, which reads nothing until `start` or `refresh` is called.
 * @example
 * const store = createSyncStore()
 * await store.start()
 */
export function createSyncStore(): SyncStore {
  const status = ref<SyncStatus | null>(null)
  const error = ref('')
  let listening = false
  let announced = ''

  /**
   * Announces a failed run by a notification, unless it was already announced.
   *
   * @param next - the new status.
   * @example
   * await announce(status)
   */
  async function announce(next: SyncStatus): Promise<void> {
    const last = next.last
    if (!last || last.ok) {
      announced = ''
      return
    }
    if (announced === last.message) return
    announced = last.message
    try {
      if (await isPermissionGranted()) {
        sendNotification({ title: `${identity.name} — Sync failed`, body: last.message })
        console.info('[template] A failed sync was announced')
      }
    } catch (reason) {
      console.warn('[template] The sync failure could not be announced:', reason)
    }
  }

  /** Reads the state again. */
  async function refresh(): Promise<void> {
    console.debug('[template] Reading the sync state')
    try {
      status.value = await syncState()
      error.value = ''
    } catch (reason) {
      // An application without a sync answers so: the Sync page says it.
      console.debug('[template] The sync state is not available:', reason)
      status.value = null
      error.value = String(reason)
    }
  }

  return {
    status,
    error,
    refresh,
    async start() {
      await refresh()
      if (status.value) announced = status.value.last && !status.value.last.ok ? status.value.last.message : ''
      if (listening) return
      listening = true
      try {
        await listen<SyncStatus>(EVENT, (event) => {
          status.value = event.payload
          void announce(event.payload)
        })
      } catch (reason) {
        console.warn('[template] The sync event is not available:', reason)
      }
    }
  }
}

/** The key the store is provided under. */
export const SYNC_STORE: InjectionKey<SyncStore> = Symbol('sync-store')

/**
 * Gets the store the application provides.
 *
 * @returns the store, or `null` outside the application.
 * @example
 * const sync = useSyncStore()
 */
export function useSyncStore(): SyncStore | null {
  return inject(SYNC_STORE, null)
}
