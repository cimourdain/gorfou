/**
 * The password protection as the frontend sees it: whether a password is set, whether the data is
 * unlocked in this run, and what the pages wait for. Nothing but the unlock prompt renders while
 * the data is locked, and the saved presets and themes are loaded once it is not.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `SecurityStore` type, `createSecurityStore`, `SECURITY_STORE` and `useSecurityStore`.
 */
import { inject, ref, type InjectionKey, type Ref } from 'vue'
import { securityStatus, securityUnlock, type SecurityStatus } from './commands'

/** The protection's state and what changes it. */
export interface SecurityStore {
  /** `null` until the backend answered; then whether a password is set. */
  enabled: Ref<boolean | null>
  /** The data can be read: no password is set, or it was entered. */
  unlocked: Ref<boolean>
  /** Asks the backend again, after a password was set, changed or removed. */
  refresh(): Promise<SecurityStatus | null>
  /** Tries the password; throws "wrong password" when it is wrong. */
  unlock(password: string): Promise<void>
  /** Resolves once the data can be read (at once when no password is set). */
  whenUnlocked(): Promise<void>
}

/**
 * Creates the store. Until `refresh` answers, the data is treated as locked so that no page
 * renders before a required unlock; a backend that can't answer (the plain browser, the tests)
 * means no password.
 *
 * @returns the store.
 * @example
 * const store = createSecurityStore()
 * await store.refresh()
 */
export function createSecurityStore(): SecurityStore {
  const enabled = ref<boolean | null>(null)
  const unlocked = ref(false)
  let waiting: (() => void)[] = []

  /** Wakes up what waits for the unlock. */
  function release(): void {
    const callbacks = waiting
    waiting = []
    callbacks.forEach((resolve) => resolve())
  }

  return {
    enabled,
    unlocked,
    async refresh() {
      console.debug('[template] Reading the password protection status')
      try {
        const status = await securityStatus()
        enabled.value = Boolean(status?.enabled)
        unlocked.value = !enabled.value || Boolean(status?.unlocked)
        if (unlocked.value) release()
        return status ?? null
      } catch (error) {
        console.warn('[template] The protection status is not available:', error)
        enabled.value = false
        unlocked.value = true
        release()
        return null
      }
    },
    async unlock(password) {
      console.info('[template] The user tried to unlock the data')
      await securityUnlock(password)
      unlocked.value = true
      release()
    },
    whenUnlocked() {
      return unlocked.value ? Promise.resolve() : new Promise<void>((resolve) => waiting.push(resolve))
    }
  }
}

/** The key the store is provided under. */
export const SECURITY_STORE: InjectionKey<SecurityStore> = Symbol('security-store')

/**
 * Gets the store the application provides.
 *
 * @returns the store, or `null` outside the application (a component mounted alone in a test).
 * @example
 * const security = useSecurityStore()
 */
export function useSecurityStore(): SecurityStore | null {
  return inject(SECURITY_STORE, null)
}
