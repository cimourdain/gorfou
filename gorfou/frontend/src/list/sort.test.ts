/**
 * Tests of the List page's sort engine. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import type { ListElement, ListStructure } from './definition'
import { directionLabels, sortElements } from './sort'

const structure: ListStructure = {
  titleLabel: 'Name',
  attributes: [
    { key: 'size', label: 'Size', type: 'number' },
    { key: 'done', label: 'Done', type: 'boolean' },
    { key: 'owner', label: 'Owner', type: 'text' }
  ]
}
const e = (id: string, title: string, values: ListElement['values'] = {}): ListElement => ({
  id,
  title,
  values,
  modified: 1
})
const ids = (list: ListElement[]) => list.map((x) => x.id).join('')

describe('sortElements', () => {
  it('sorts numbers numerically and text without regard to case', () => {
    const items = [e('a', 'b', { size: 10 }), e('b', 'A', { size: 9 }), e('c', 'c', { size: 100 })]
    expect(ids(sortElements(items, [{ key: 'size', direction: 'asc' }], structure))).toBe('bac')
    expect(ids(sortElements(items, [{ key: 'title', direction: 'asc' }], structure))).toBe('bac')
    expect(ids(sortElements(items, [{ key: 'size', direction: 'desc' }], structure))).toBe('cab')
  })

  it('sorts booleans false before true, and the reverse when descending', () => {
    const items = [e('a', 'a', { done: true }), e('b', 'b', { done: false })]
    expect(ids(sortElements(items, [{ key: 'done', direction: 'asc' }], structure))).toBe('ba')
    expect(ids(sortElements(items, [{ key: 'done', direction: 'desc' }], structure))).toBe('ab')
  })

  it('breaks ties with the next entry and keeps the original order when all are equal', () => {
    const items = [
      e('a', 'x', { owner: 'Ada', size: 2 }),
      e('b', 'x', { owner: 'Ada', size: 1 }),
      e('c', 'x', { owner: 'Bob', size: 1 }),
      e('d', 'x', { owner: 'Bob', size: 1 })
    ]
    const order = [
      { key: 'owner', direction: 'asc' as const },
      { key: 'size', direction: 'asc' as const }
    ]
    expect(ids(sortElements(items, order, structure))).toBe('bacd')
    expect(ids(sortElements(items, [], structure))).toBe('abcd')
  })

  it('puts missing values last whatever the direction, ignores unknown keys, keeps its input', () => {
    const items = [e('a', 'a'), e('b', 'b', { size: 1 })]
    expect(ids(sortElements(items, [{ key: 'size', direction: 'asc' }], structure))).toBe('ba')
    expect(ids(sortElements(items, [{ key: 'size', direction: 'desc' }], structure))).toBe('ba')
    expect(ids(sortElements(items, [{ key: 'nope', direction: 'desc' }], structure))).toBe('ab')
    expect(ids(items)).toBe('ab')
  })
})

describe('directionLabels', () => {
  it('words the directions per type', () => {
    expect(directionLabels('number').asc).toBe('Low to high')
    expect(directionLabels('text').desc).toBe('Z to A')
  })
})
