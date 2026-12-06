/**
 * The List page's sort engine: a pure, stable, multi-field ordering.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `sortElements`, `directionLabels`.
 */
import {
  TITLE_FIELD,
  type AttributeType,
  type ListElement,
  type ListStructure,
  type SortEntry
} from './definition'

/**
 * Compares two values of one attribute: numbers numerically, strings case-insensitively, booleans
 * false before true, dates as text (ISO dates sort chronologically). A missing value comes last
 * whatever the direction.
 *
 * @param a - the first value.
 * @param b - the second value.
 * @returns a negative, zero or positive number, and whether a missing value decided.
 * @example
 * compareValues(1, 2) // -1
 */
function compareValues(
  a: ListElement['values'][string] | undefined,
  b: ListElement['values'][string] | undefined
): { result: number; missing: boolean } {
  const noA = a === null || a === undefined
  const noB = b === null || b === undefined
  if (noA || noB) return { result: noA === noB ? 0 : noA ? 1 : -1, missing: true }
  if (typeof a === 'number' && typeof b === 'number') return { result: a - b, missing: false }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return { result: Number(a) - Number(b), missing: false }
  }
  return {
    result: String(a).localeCompare(String(b), undefined, { sensitivity: 'base' }),
    missing: false
  }
}

/**
 * Orders elements by a list of entries; the first decides, the next ones break its ties. The sort
 * is stable: elements equal on every entry keep their relative order. The input is not changed.
 *
 * @param elements - the elements.
 * @param order - the entries; an unknown key is ignored.
 * @param structure - the data's structure, which tells the entries' types.
 * @returns the ordered elements.
 * @example
 * sortElements(elements, [{ key: 'size', direction: 'desc' }], structure)
 */
export function sortElements(
  elements: readonly ListElement[],
  order: readonly SortEntry[],
  structure: ListStructure
): ListElement[] {
  const known = order.filter(
    (e) => e.key === TITLE_FIELD || structure.attributes.some((a) => a.key === e.key)
  )
  return [...elements].sort((x, y) => {
    for (const { key, direction } of known) {
      const value = (e: ListElement) => (key === TITLE_FIELD ? e.title : e.values[key])
      const { result, missing } = compareValues(value(x), value(y))
      if (result !== 0) return missing || direction === 'asc' ? result : -result
    }
    return 0
  })
}

/**
 * Words the two directions for a type of attribute.
 *
 * @param type - the attribute's type.
 * @returns the labels of the ascending and descending directions.
 * @example
 * directionLabels('number') // { asc: 'Low to high', desc: 'High to low' }
 */
export function directionLabels(type: AttributeType): { asc: string; desc: string } {
  switch (type) {
    case 'number':
      return { asc: 'Low to high', desc: 'High to low' }
    case 'boolean':
      return { asc: 'No first', desc: 'Yes first' }
    case 'date':
      return { asc: 'Oldest first', desc: 'Newest first' }
    default:
      return { asc: 'A to Z', desc: 'Z to A' }
  }
}
