/**
 * The list contract: what an application provides to get the template's List page. The structure
 * of its data (declared once in its folder and read by the backend too) and the list's
 * definition, which grows with the List Stories (search now; view modes, sort, filters and actions
 * later). No attribute name appears in the template.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `AttributeType`, `ListAttribute`, `ListStructure`, `ListElement` and
 * `ListDefinition` types, `LIST_DEFINITION`, `useListDefinition`,
 * `TITLE_FIELD` and `labelOf`.
 */
import { inject, type InjectionKey } from 'vue'

/** The type of an attribute's values. */
export type AttributeType = 'text' | 'number' | 'boolean' | 'date'

/** One attribute of the elements. */
export interface ListAttribute {
  /** Its key in an element's `values`. */
  key: string
  /** Its label, as the page shows it. */
  label: string
  /** The type of its values. */
  type: AttributeType
}

/** The structure of the application's data: the shape of `structure.json`. */
export interface ListStructure {
  /** The label of the element's title. */
  titleLabel: string
  /** The attributes besides the identifier and the title. */
  attributes: readonly ListAttribute[]
}

/** An element, as the backend's `list_elements` command returns it. */
export interface ListElement {
  /** Its stable identifier. */
  id: string
  /** Its title. */
  title: string
  /** Its attributes' values, by key; an attribute may be missing. */
  values: Record<string, string | number | boolean | null>
  /** When it was last modified, in milliseconds since the Unix epoch. */
  modified: number
}

/** What the application provides for the List page. */
export interface ListDefinition {
  /** The structure of its data. */
  structure: ListStructure
  /** The fields the search looks in: `title` and/or attribute keys. */
  searchedFields: readonly string[]
}

/** The name the element's title has among the searched fields. */
export const TITLE_FIELD = 'title'

/** The key the application provides its list definition under. */
export const LIST_DEFINITION: InjectionKey<ListDefinition> = Symbol('list-definition')

/**
 * Reads, from a component's setup, the application's list definition.
 *
 * @returns the definition, or `null` when the application declared none.
 * @example
 * const definition = useListDefinition()
 */
export function useListDefinition(): ListDefinition | null {
  return inject(LIST_DEFINITION, null)
}

/**
 * Formats an attribute's value for a row.
 *
 * @param value - the stored value, possibly missing.
 * @returns its text: `Yes`/`No` for a boolean, an empty string for a missing value.
 * @example
 * labelOf(true) // 'Yes'
 */
export function labelOf(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}
