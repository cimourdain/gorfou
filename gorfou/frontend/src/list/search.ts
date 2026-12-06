/**
 * The List page's search engine: the search text is a case-insensitive regular expression tested
 * against the definition's searched fields.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `Search` type, `compileSearch` and `searchElements`.
 */
import { labelOf, TITLE_FIELD, type ListElement } from './definition'

/** A compiled search. */
export type Search =
  | { valid: true; test: (element: ListElement) => boolean }
  | { valid: false; error: string }

/**
 * Compiles a search text. An empty text matches every element.
 *
 * @param text - the user's regular expression, such as `^foo-.*-(web|bff)$`.
 * @param fields - the searched fields: `title` and/or attribute keys.
 * @returns a valid search, or an invalid one holding the error, never an exception.
 * @example
 * compileSearch('pay|pricing', ['title']).valid // true
 * compileSearch('(', ['title']).valid // false
 */
export function compileSearch(text: string, fields: readonly string[]): Search {
  if (text === '') return { valid: true, test: () => true }
  let pattern: RegExp
  try {
    pattern = new RegExp(text, 'i')
  } catch (error) {
    console.warn('[template] The search is not a valid regular expression')
    return { valid: false, error: error instanceof Error ? error.message : String(error) }
  }
  return {
    valid: true,
    test: (element) =>
      fields.some((field) =>
        pattern.test(field === TITLE_FIELD ? element.title : labelOf(element.values[field]))
      )
  }
}

/**
 * Narrows the elements to those a search matches.
 *
 * @param elements - every element.
 * @param search - the compiled search.
 * @returns the matching elements, none for an invalid search.
 * @example
 * searchElements(elements, compileSearch('^a', ['title']))
 */
export function searchElements(elements: readonly ListElement[], search: Search): ListElement[] {
  return search.valid ? elements.filter(search.test) : []
}
