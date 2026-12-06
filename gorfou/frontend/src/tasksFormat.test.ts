/**
 * Tests of the words of the background tasks pages. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import { describeFrequency, formatTime, statusLabel } from './tasksFormat'

describe('tasksFormat', () => {
  it('describes a frequency in words', () => {
    expect(describeFrequency({ kind: 'once', at: 0 })).toBe('Once')
    expect(describeFrequency({ kind: 'every', every: 1, unit: 'days' })).toBe('Every day')
    expect(describeFrequency({ kind: 'every', every: 2, unit: 'hours' })).toBe('Every 2 hours')
  })

  it('names a status and shows a date', () => {
    expect(statusLabel('succeeded')).toBe('Succeeded')
    expect(formatTime(0)).toContain('19')
  })
})
