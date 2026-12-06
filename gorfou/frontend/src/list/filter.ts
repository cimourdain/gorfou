/**
 * The List page's filter engine. One group per filtered attribute. A text or boolean attribute has a
 * categorical group: an element passes when it matches at least one included value (when there are
 * any) and no excluded value (OR within the group). A number or date attribute has a range group:
 * inclusive, each end optional. An element must pass every group with something set (AND across
 * groups); a group with nothing set never excludes anything.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `isRange`, `isSet`, `activeFilters`, `distinctValues`, `filterElements` and `cycleValue`.
 */
import type {
  FilterState,
  FilterValue,
  ListAttribute,
  ListElement,
  ListStructure
} from './definition'

/**
 * Tells whether a group is a range.
 *
 * @param value - the group.
 * @returns `true` for a range.
 * @example
 * isRange({ min: '1', max: '' }) // true
 */
export function isRange(value: FilterValue): value is { min: string; max: string } {
  return 'min' in value
}

/**
 * Tells whether a group has something set.
 *
 * @param value - the group, possibly missing.
 * @returns `true` when it includes or excludes a value, or has an end.
 * @example
 * isSet({ include: [], exclude: ['a'] }) // true
 */
export function isSet(value: FilterValue | undefined): boolean {
  if (!value) return false
  return isRange(value)
    ? value.min !== '' || value.max !== ''
    : value.include.length + value.exclude.length > 0
}

/**
 * Counts the groups with something set.
 *
 * @param filters - the filters.
 * @returns the number of active groups.
 * @example
 * activeFilters({}) // 0
 */
export function activeFilters(filters: FilterState): number {
  return Object.values(filters).filter(isSet).length
}

/**
 * Lists the distinct values an attribute has among the elements, as strings, sorted.
 *
 * @param elements - the elements.
 * @param key - the attribute's key.
 * @returns the values (`'true'`/`'false'` for a boolean), without the missing ones.
 * @example
 * distinctValues(elements, 'owner') // ['Ada', 'Grace']
 */
export function distinctValues(elements: readonly ListElement[], key: string): string[] {
  const seen = new Set<string>()
  for (const element of elements) {
    const value = element.values[key]
    if (value !== null && value !== undefined) seen.add(String(value))
  }
  return [...seen].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

/**
 * Moves a value through its tri-state: unset, then included, then excluded, then unset.
 *
 * @param group - the categorical group, possibly missing.
 * @param value - the value to cycle.
 * @returns the new group; the argument is not changed.
 * @example
 * cycleValue(undefined, 'Ada') // { include: ['Ada'], exclude: [] }
 */
export function cycleValue(
  group: { include: string[]; exclude: string[] } | undefined,
  value: string
): { include: string[]; exclude: string[] } {
  const include = group?.include ?? []
  const exclude = group?.exclude ?? []
  if (include.includes(value)) {
    return { include: include.filter((v) => v !== value), exclude: [...exclude, value] }
  }
  if (exclude.includes(value)) {
    return { include, exclude: exclude.filter((v) => v !== value) }
  }
  return { include: [...include, value], exclude }
}

/**
 * Tells whether a value passes a group.
 *
 * @param attribute - the filtered attribute.
 * @param group - the group.
 * @param value - the element's value, possibly missing.
 * @returns `true` when it passes.
 * @example
 * passes({ key: 'size', label: 'Size', type: 'number' }, { min: '2', max: '' }, 3) // true
 */
function passes(
  attribute: ListAttribute,
  group: FilterValue,
  value: ListElement['values'][string] | undefined
): boolean {
  const missing = value === null || value === undefined
  if (isRange(group)) {
    if (missing) return false
    if (attribute.type === 'number') {
      const number = Number(value)
      return (
        (group.min === '' || number >= Number(group.min)) &&
        (group.max === '' || number <= Number(group.max))
      )
    }
    const text = String(value)
    return (group.min === '' || text >= group.min) && (group.max === '' || text <= group.max)
  }
  const text = missing ? null : String(value)
  if (text !== null && group.exclude.includes(text)) return false
  return group.include.length === 0 || (text !== null && group.include.includes(text))
}

/**
 * Keeps the elements that pass every group with something set.
 *
 * @param elements - the elements.
 * @param filters - the filters; a key that is not an attribute of the structure is ignored.
 * @param structure - the data's structure.
 * @returns the passing elements, in their order.
 * @example
 * filterElements(elements, { owner: { include: ['Ada'], exclude: [] } }, structure)
 */
export function filterElements(
  elements: readonly ListElement[],
  filters: FilterState,
  structure: ListStructure
): ListElement[] {
  const active = Object.entries(filters).flatMap(([key, group]) => {
    const attribute = structure.attributes.find((a) => a.key === key)
    return attribute && isSet(group) ? [{ attribute, group }] : []
  })
  if (active.length === 0) return [...elements]
  return elements.filter((element) =>
    active.every(({ attribute, group }) => passes(attribute, group, element.values[attribute.key]))
  )
}
