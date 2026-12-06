/**
 * Tests of the List page's filter engine. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import type { ListElement, ListStructure } from './definition'
import { activeFilters, cycleValue, distinctValues, filterElements } from './filter'

const structure: ListStructure = {
  titleLabel: 'Name',
  attributes: [
    { key: 'owner', label: 'Owner', type: 'text' },
    { key: 'size', label: 'Size', type: 'number' },
    { key: 'done', label: 'Done', type: 'boolean' },
    { key: 'due', label: 'Due', type: 'date' }
  ]
}
const e = (id: string, values: ListElement['values']): ListElement => ({
  id,
  title: id,
  values,
  modified: 1
})
const items = [
  e('1', { owner: 'Ada', size: 1, done: true, due: '2026-01-10' }),
  e('2', { owner: 'Bob', size: 5, done: false, due: '2026-03-10' }),
  e('3', { owner: 'Cy', size: 9, done: true }),
  e('4', {})
]
const ids = (list: ListElement[]) => list.map((x) => x.id).join('')

describe('filterElements', () => {
  it('passes everything when nothing is set', () => {
    expect(ids(filterElements(items, {}, structure))).toBe('1234')
    expect(ids(filterElements(items, { owner: { include: [], exclude: [] } }, structure))).toBe(
      '1234'
    )
  })

  it('ORs the included values and removes the excluded ones within a group', () => {
    const only = (include: string[], exclude: string[]) =>
      ids(filterElements(items, { owner: { include, exclude } }, structure))
    expect(only(['Ada', 'Bob'], [])).toBe('12')
    expect(only([], ['Ada'])).toBe('234')
    expect(only(['Ada', 'Bob'], ['Bob'])).toBe('1')
  })

  it('ANDs the groups with something set', () => {
    const filters = {
      owner: { include: ['Ada', 'Cy'], exclude: [] },
      done: { include: ['true'], exclude: [] },
      size: { min: '2', max: '' }
    }
    expect(ids(filterElements(items, filters, structure))).toBe('3')
  })

  it('applies inclusive ranges to numbers and dates, and drops missing values', () => {
    expect(ids(filterElements(items, { size: { min: '1', max: '5' } }, structure))).toBe('12')
    expect(ids(filterElements(items, { size: { min: '', max: '1' } }, structure))).toBe('1')
    expect(ids(filterElements(items, { due: { min: '2026-02-01', max: '' } }, structure))).toBe('2')
  })

  it('ignores an unknown attribute', () => {
    expect(ids(filterElements(items, { nope: { include: ['x'], exclude: [] } }, structure))).toBe(
      '1234'
    )
  })
})

describe('helpers', () => {
  it('lists distinct values sorted, counts active groups and cycles the tri-state', () => {
    expect(distinctValues(items, 'owner')).toEqual(['Ada', 'Bob', 'Cy'])
    expect(distinctValues(items, 'done')).toEqual(['false', 'true'])
    expect(activeFilters({ a: { include: [], exclude: [] }, b: { min: '1', max: '' } })).toBe(1)
    const included = cycleValue(undefined, 'x')
    expect(included).toEqual({ include: ['x'], exclude: [] })
    const excluded = cycleValue(included, 'x')
    expect(excluded).toEqual({ include: [], exclude: ['x'] })
    expect(cycleValue(excluded, 'x')).toEqual({ include: [], exclude: [] })
  })
})
