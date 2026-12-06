/**
 * The words of the background tasks pages: dates, the status of a run and a schedule's frequency.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `formatTime`, `statusLabel` and `describeFrequency`.
 */
import type { TaskFrequency, TaskRun } from './commands'

/**
 * Shows a date and time in the user's locale.
 *
 * @param millis - milliseconds since the Unix epoch.
 * @returns for instance "12/6/2026, 10:30:00 AM".
 * @example
 * formatTime(0) // the Unix epoch, in the user's time zone
 */
export function formatTime(millis: number): string {
  return new Date(millis).toLocaleString()
}

/**
 * Says where a run is, in words.
 *
 * @param status - the run's status.
 * @returns "Queued", "Running", "Succeeded" or "Failed".
 * @example
 * statusLabel('failed') // 'Failed'
 */
export function statusLabel(status: TaskRun['status']): string {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

/**
 * Describes how often a schedule runs.
 *
 * @param frequency - the schedule's frequency.
 * @returns for instance "Every 2 hours" or "Once".
 * @example
 * describeFrequency({ kind: 'every', every: 1, unit: 'days' }) // 'Every day'
 */
export function describeFrequency(frequency: TaskFrequency): string {
  if (frequency.kind === 'once') return 'Once'
  const unit = frequency.unit.slice(0, -1)
  return frequency.every === 1 ? `Every ${unit}` : `Every ${frequency.every} ${frequency.unit}`
}
