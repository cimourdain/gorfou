/**
 * Tests of the List page's search engine. Exports nothing.
 */
import { describe, expect, it } from 'vitest'
import type { ListElement } from './definition'
import { compileSearch, searchElements } from './search'

const element = (id: string, title: string, owner: string): ListElement => ({
  id,
  title,
  values: { owner, done: true },
  modified: 1
})
const elements = [
  element('1', 'foo-api-web', 'Ada'),
  element('2', 'foo-api-db', 'Grace'),
  element('3', 'Pricing sheet', 'Linus')
]

describe('compileSearch', () => {
  it('matches everything for an empty text', () => {
    expect(searchElements(elements, compileSearch('', ['title']))).toHaveLength(3)
  })

  it('is a case-insensitive regular expression on the searched fields', () => {
    const ids = (text: string, fields = ['title']) =>
      searchElements(elements, compileSearch(text, fields)).map((e) => e.id)
    expect(ids('^foo-.*-(web|bff)$')).toEqual(['1'])
    expect(ids('PAY|pricing')).toEqual(['3'])
    expect(ids('grace', ['owner'])).toEqual(['2'])
    expect(ids('grace')).toEqual([])
    expect(ids('yes', ['done'])).toHaveLength(3)
  })

  it('flags an invalid expression without throwing, and shows no element', () => {
    const search = compileSearch('(', ['title'])
    expect(search.valid).toBe(false)
    expect(searchElements(elements, search)).toEqual([])
  })
})
