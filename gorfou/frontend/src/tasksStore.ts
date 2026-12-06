/**
 * The background tasks as the frontend sees them: the last snapshot of the backend runner (the tasks,
 * the run in progress, the queue, the history, the schedules), kept up to date by the runner's
 * `template-tasks-changed` event, so that a running task's progress shows without a reload.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `TasksStore` type, `createTasksStore`, `TASKS_STORE` and `useTasksStore`.
 */
import { inject, ref, type InjectionKey, type Ref } from 'vue'
import { listen } from '@tauri-apps/api/event'
import { tasksState, type TasksSnapshot } from './commands'

/** The name of the event the backend emits after every change. */
const EVENT = 'template-tasks-changed'

/** The tasks' state and what keeps it current. */
export interface TasksStore {
  /** The last snapshot, `null` until the first answer. */
  snapshot: Ref<TasksSnapshot | null>
  /** Why the state could not be read, if it could not. */
  error: Ref<string>
  /** Reads the state again. */
  refresh(): Promise<void>
  /** Reads the state and starts listening to the runner's event (once). */
  start(): Promise<void>
}

/**
 * Creates the store.
 *
 * @returns the store, which reads nothing until `start` or `refresh` is called.
 * @example
 * const store = createTasksStore()
 * await store.start()
 */
export function createTasksStore(): TasksStore {
  const snapshot = ref<TasksSnapshot | null>(null)
  const error = ref('')
  let listening = false

  /** Reads the state again. */
  async function refresh(): Promise<void> {
    console.debug('[template] Reading the background tasks')
    try {
      snapshot.value = await tasksState()
      error.value = ''
    } catch (reason) {
      console.error('[template] The background tasks could not be read:', reason)
      error.value = String(reason)
    }
  }

  return {
    snapshot,
    error,
    refresh,
    async start() {
      await refresh()
      if (listening) return
      listening = true
      try {
        await listen<TasksSnapshot>(EVENT, (event) => {
          snapshot.value = event.payload
        })
      } catch (reason) {
        console.warn('[template] The tasks event is not available:', reason)
      }
    }
  }
}

/** The key the store is provided under. */
export const TASKS_STORE: InjectionKey<TasksStore> = Symbol('tasks-store')

/**
 * Gets the store the application provides.
 *
 * @returns the store, or `null` outside the application.
 * @example
 * const tasks = useTasksStore()
 */
export function useTasksStore(): TasksStore | null {
  return inject(TASKS_STORE, null)
}
