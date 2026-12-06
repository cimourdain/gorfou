/**
 * Tests of the Background Tasks pages: the task list, the three tabs with their counts, the live
 * progress of the running task, a task's own page (run now, schedules, history), the retention and
 * the purge. Exports nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { createMemoryHistory } from 'vue-router'
import { listen } from '@tauri-apps/api/event'
import * as commands from '../commands'
import type { TasksSnapshot, TaskRun } from '../commands'
import { createTemplateApp } from '../app'

vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(async () => () => {}) }))
vi.mock('../commands', () => ({
  collectionGet: vi.fn(async () => ({ items: [], deletions: [] })),
  listElements: vi.fn(async () => []),
  securityStatus: vi.fn(async () => ({ enabled: false, unlocked: true })),
  storageLoad: vi.fn(async () => null),
  storageSave: vi.fn(),
  taskRun: vi.fn(),
  taskSchedulePut: vi.fn(),
  taskScheduleRemove: vi.fn(),
  tasksPurge: vi.fn(),
  tasksRetentionSet: vi.fn(),
  tasksState: vi.fn()
}))

const mounted: (() => void)[] = []
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount()
})

/**
 * Builds a run of a task.
 *
 * @param id - the run's identifier.
 * @param task - the task's key.
 * @param status - where it is.
 * @param steps - what it reported.
 * @returns the run.
 * @example
 * const run = makeRun('r1', 'quick-task', 'running', ['Step 1 of 2…'])
 */
function makeRun(id: string, task: string, status: TaskRun['status'], steps: string[] = []): TaskRun {
  return { id, task, requested: 1, started: 1, finished: status === 'running' ? null : 2, status, steps, error: null, trigger: 'manual' }
}

const SNAPSHOT: TasksSnapshot = {
  tasks: [
    { key: 'quick-task', label: 'Quick task', description: 'A placeholder.' },
    { key: 'long-task', label: 'Long task', description: 'Another placeholder.' }
  ],
  running: makeRun('r1', 'long-task', 'running', ['Step 1 of 5…', 'Step 2 of 5…']),
  queued: [{ ...makeRun('r2', 'quick-task', 'queued'), started: null }],
  history: [makeRun('r0', 'quick-task', 'succeeded', ['Step 1 of 2…', 'Step 2 of 2…'])],
  schedules: [
    {
      id: 's1',
      task: 'quick-task',
      frequency: { kind: 'every', every: 2, unit: 'hours' },
      nextRun: 5,
      modified: 1
    }
  ],
  retentionDays: 5,
  locked: false
}

beforeEach(() => {
  vi.mocked(commands.tasksState).mockReset().mockResolvedValue(SNAPSHOT)
  for (const name of ['taskRun', 'taskSchedulePut', 'taskScheduleRemove', 'tasksPurge', 'tasksRetentionSet'] as const) {
    vi.mocked(commands[name]).mockReset().mockResolvedValue(undefined as never)
  }
  vi.mocked(listen).mockClear()
})

/**
 * Mounts the application on a route.
 *
 * @param path - the route to open.
 * @returns the element holding the application.
 * @example
 * const root = await mountAt('/settings/background-tasks')
 */
async function mountAt(path: string) {
  const started = createTemplateApp({}, createMemoryHistory())
  const root = document.createElement('div')
  document.body.append(root)
  started.app.mount(root)
  mounted.push(() => {
    started.app.unmount()
    root.remove()
  })
  await started.security.refresh()
  await started.tasks.start()
  await started.router.push(path)
  await flushPromises()
  return root
}

/**
 * Clicks the first button or tab with a text.
 *
 * @param root - the element to search.
 * @param text - the start of its text.
 * @example
 * await click(root, 'History')
 */
async function click(root: HTMLElement, text: string): Promise<void> {
  const button = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(text))
  if (!button) throw new Error(`no button ${text}`)
  button.click()
  await flushPromises()
}

describe('Settings → Background Tasks', () => {
  it('lists the tasks with a link to their page, and the tabs with their counts', async () => {
    const root = await mountAt('/settings/background-tasks')
    const links = [...root.querySelectorAll<HTMLAnchorElement>('a.task-name')]
    expect(links.map((a) => a.textContent)).toEqual(['Quick task', 'Long task'])
    expect(links[0].getAttribute('href')).toContain('/settings/background-tasks/quick-task')
    const tabs = [...root.querySelectorAll('[role="tab"]')].map((t) => t.textContent?.replace(/\s+/g, ' ').trim())
    expect(tabs).toEqual(['Queued 2', 'Planned 1', 'History 1'])
  })

  it('shows the running task first with its current step, then the queue', async () => {
    const root = await mountAt('/settings/background-tasks')
    const rows = [...root.querySelectorAll('.run')]
    expect(rows).toHaveLength(2)
    expect(rows[0].getAttribute('data-status')).toBe('running')
    expect(rows[0].querySelector('[data-test="current-step"]')?.textContent?.trim()).toBe('Step 2 of 5…')
    expect(rows[1].getAttribute('data-status')).toBe('queued')
  })

  it('updates the running task live from the runner event', async () => {
    const root = await mountAt('/settings/background-tasks')
    const handler = vi.mocked(listen).mock.calls[0][1] as (event: { payload: TasksSnapshot }) => void
    handler({
      payload: {
        ...SNAPSHOT,
        running: makeRun('r1', 'long-task', 'running', ['Step 1 of 5…', 'Step 2 of 5…', 'Step 3 of 5…'])
      }
    })
    await flushPromises()
    expect(root.querySelector('[data-test="current-step"]')?.textContent?.trim()).toBe('Step 3 of 5…')
    expect(tasksStateCalls()).toBeGreaterThan(0)
  })

  it('shows the planned schedules naming their task, and the history with its log', async () => {
    const root = await mountAt('/settings/background-tasks')
    await click(root, 'Planned')
    expect(root.querySelector('.schedule')?.textContent).toContain('Quick task')
    expect(root.querySelector('.schedule')?.textContent).toContain('Every 2 hours')
    await click(root, 'History')
    const entry = root.querySelector('.run')!
    expect(entry.textContent).toContain('Quick task')
    expect(entry.textContent).toContain('Succeeded')
    expect(entry.textContent).toContain('Step 2 of 2…')
  })

  it('sets the retention and purges the history', async () => {
    const root = await mountAt('/settings/background-tasks')
    await click(root, 'History')
    const input = root.querySelector<HTMLInputElement>('.retention input')!
    input.value = '30'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    await click(root, 'Save')
    expect(commands.tasksRetentionSet).toHaveBeenCalledWith(30)
    await click(root, 'Purge now')
    expect(commands.tasksPurge).toHaveBeenCalled()
  })
})

describe("a task's own page", () => {
  it('runs the task on request, like the other requests', async () => {
    const root = await mountAt('/settings/background-tasks/quick-task')
    expect(root.textContent).toContain('Quick task')
    expect(root.textContent).toContain('A placeholder.')
    await click(root, 'Run now')
    expect(commands.taskRun).toHaveBeenCalledWith('quick-task')
    expect(root.querySelector('[role="status"]')?.textContent).toContain('requested')
  })

  it('adds, and removes, a schedule of this task only', async () => {
    const root = await mountAt('/settings/background-tasks/quick-task')
    await click(root, 'Plannification')
    expect(root.querySelectorAll('.schedule')).toHaveLength(1)
    await click(root, 'Add a schedule')
    const every = root.querySelector<HTMLInputElement>('input[type="number"]')!
    every.value = '3'
    every.dispatchEvent(new Event('input'))
    await flushPromises()
    await click(root, 'Save the schedule')
    expect(commands.taskSchedulePut).toHaveBeenCalledWith(null, 'quick-task', {
      kind: 'every',
      every: 3,
      unit: 'days'
    })
    await click(root, 'Remove')
    expect(commands.taskScheduleRemove).toHaveBeenCalledWith('s1')
  })

  it("shows only this task's runs in its history", async () => {
    const root = await mountAt('/settings/background-tasks/quick-task')
    await click(root, 'History')
    const rows = [...root.querySelectorAll('.run')]
    expect(rows).toHaveLength(2) // the one waiting and the one done: not the long task's
    expect(root.textContent).not.toContain('Step 2 of 5')
  })

  it('says when the task does not exist', async () => {
    const root = await mountAt('/settings/background-tasks/nope')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain("doesn't exist")
  })
})

/**
 * Counts the reads of the tasks' state.
 *
 * @returns the number of calls.
 * @example
 * tasksStateCalls()
 */
function tasksStateCalls(): number {
  return vi.mocked(commands.tasksState).mock.calls.length
}
