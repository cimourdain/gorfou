/**
 * The list contract: what an application provides to get the template's List page. The structure
 * of its data (declared once in its folder and read by the backend too) and the list's
 * definition, which grows with the List Stories (search now; view modes, sort, filters and actions
 * later). No attribute name appears in the template.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `SearchMode`, `searchModesOf`, `DEFAULT_SEARCH_MODE`, the `AttributeType`, `ListAttribute`, `ListStructure`, `ListElement` and
 * `ListDefinition`, `ElementAction`, `ActionResult`, `ActionProblem`, `FilterState`, `FilterValue`, `SortEntry`, `SortDirection` and `ViewMode` types, `sortSettings`, `VIEW_MODES`, `viewSettings`, `LIST_DEFINITION`, `useListDefinition`,
 * `TITLE_FIELD`, `labelOf`, `imageKey` and `imagesOf`.
 */
import { inject, type Component, type InjectionKey } from 'vue'
import { SearchIcon } from './listIcons'

/** The type of an attribute's values. */
export type AttributeType = 'text' | 'number' | 'boolean' | 'date' | 'images'

/** A stored value: an `images` attribute holds a list of image addresses. */
export type ListValue = string | number | boolean | null | string[]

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
  values: Record<string, ListValue>
  /** When it was last modified, in milliseconds since the Unix epoch. */
  modified: number
}

/** How the elements are laid out. */
export type ViewMode = 'grid' | 'list'

/** Every view mode the template knows. */
export const VIEW_MODES: readonly ViewMode[] = ['grid', 'list']

/** The direction of a sort entry. */
export type SortDirection = 'asc' | 'desc'

/** One entry of the sort order: the first decides, the next ones break its ties. */
export interface SortEntry {
  /** `title` or an attribute key. */
  key: string
  /** The direction. */
  direction: SortDirection
}

/**
 * What one filter group holds: for a text or boolean attribute the values to include and to
 * exclude (a boolean's are `'true'` and `'false'`); for a number or date attribute an inclusive
 * range, `''` for an open end.
 */
export type FilterValue = { include: string[]; exclude: string[] } | { min: string; max: string }

/** The filters set, by attribute key; an attribute without an entry has nothing set. */
export type FilterState = Record<string, FilterValue>

/** What an action reports about one element it did not handle. */
export interface ActionProblem {
  /** The element's identifier. */
  id: string
  /** Why, for the user. */
  reason: string
}

/** What running an action reports: the elements it skipped and those it failed on. */
export interface ActionResult {
  /** Elements the action had nothing to do with. */
  skipped?: readonly ActionProblem[]
  /** Elements the action failed on. */
  failed?: readonly ActionProblem[]
}

/** An action on the selected elements, which the application declares. */
export interface ElementAction {
  /** Its stable key. */
  key: string
  /** Its label in the action menu. */
  label: string
  /**
   * Runs it on the selected elements.
   *
   * @param elements - the selected elements.
   * @returns what it skipped or failed on; a rejection fails the whole run.
   */
  run(elements: readonly ListElement[]): Promise<ActionResult>
}

/** A way to search: which fields the text is tested against, and the button that picks it. */
export interface SearchMode {
  /** Its stable identifier, kept in the address; unique among the modes. */
  key: string
  /** Its name, for the button's tooltip and the search box's placeholder. */
  label: string
  /** The icon of the button, a component such as the ones `svgIcon` makes. */
  icon: Component
  /** The fields the search looks in: `title` and/or attribute keys. */
  fields: readonly string[]
}

/** The key of the template's own search mode, which tests `searchedFields`. */
export const DEFAULT_SEARCH_MODE = 'default'

/** What the application provides for the List page. */
export interface ListDefinition {
  /** The structure of its data. */
  structure: ListStructure
  /** The fields the default search looks in: `title` and/or attribute keys (`['title']` is usual). */
  searchedFields: readonly string[]
  /**
   * Search modes besides the default one (the regular expression on `searchedFields`). The button that
   * switches the mode is shown only when there is at least one.
   */
  searchModes?: readonly SearchMode[]
  /** The view modes offered; both when missing. */
  viewModes?: readonly ViewMode[]
  /** The view mode at first; the first offered when missing. */
  defaultView?: ViewMode
  /** The attribute keys the View menu lets be shown or hidden; every attribute when missing. */
  viewAttributes?: readonly string[]
  /**
   * The actions offered on each element, as a button on its card and on its row. They run on that
   * element alone, and report like the actions on a selection.
   */
  itemActions?: readonly ElementAction[]
  /** The actions on a selection; without any, the page offers no selection. */
  actions?: readonly ElementAction[]
  /**
   * The attributes shown as a tag, by key: the function gives the tag's text from the attribute's
   * value (possibly missing), or `null` for no tag at all. The other attributes show their value.
   */
  tags?: Readonly<Record<string, (value: ListValue | undefined) => string | null>>
  /** The attribute keys that get a filter group in the Filter popover; none when missing. */
  filters?: readonly string[]
  /** The fields the Sort menu offers: `title` and/or attribute keys; all of them when missing. */
  sortCriteria?: readonly string[]
  /** The order at first; the title ascending when missing. */
  defaultSort?: readonly SortEntry[]
  /** The attribute keys shown at first; every `viewAttributes` key when missing. */
  defaultVisible?: readonly string[]
}

/**
 * Reads the view settings of a definition with their defaults.
 *
 * @param definition - the application's definition.
 * @returns the offered modes, the first mode, the attributes that can be shown, and those shown at
 * first.
 * @example
 * viewSettings(definition).modes // ['grid', 'list']
 */
export function viewSettings(definition: ListDefinition): {
  modes: readonly ViewMode[]
  mode: ViewMode
  attributes: readonly ListAttribute[]
  visible: readonly string[]
} {
  const modes = definition.viewModes?.length ? definition.viewModes : VIEW_MODES
  const keys = definition.viewAttributes ?? definition.structure.attributes.map((a) => a.key)
  // An images attribute is offered like the others: ticked, the pictures show.
  const attributes = definition.structure.attributes.filter((a) => keys.includes(a.key))
  const first = definition.defaultVisible ?? attributes.map((a) => a.key)
  return {
    modes,
    mode:
      definition.defaultView && modes.includes(definition.defaultView)
        ? definition.defaultView
        : modes[0],
    attributes,
    visible: attributes.map((a) => a.key).filter((k) => first.includes(k))
  }
}

/**
 * Lists the search modes a definition offers: the default one first, then the application's.
 *
 * @param definition - the application's definition.
 * @returns the modes; only the default one when the application adds none.
 * @example
 * searchModesOf(definition).map((m) => m.key) // ['default', 'owner']
 */
export function searchModesOf(definition: ListDefinition): SearchMode[] {
  return [
    {
      key: DEFAULT_SEARCH_MODE,
      label: definition.structure.titleLabel,
      icon: SearchIcon,
      fields: definition.searchedFields
    },
    ...(definition.searchModes ?? [])
  ]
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
export function labelOf(value: ListValue | undefined): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.join(', ')
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

/**
 * Reads the sort settings of a definition with their defaults.
 *
 * @param definition - the application's definition.
 * @returns the offered fields (`title` and attribute keys, each with its label and type) and the
 * order at first.
 * @example
 * sortSettings(definition).order // [{ key: 'title', direction: 'asc' }]
 */
export function sortSettings(definition: ListDefinition): {
  criteria: { key: string; label: string; type: AttributeType }[]
  order: SortEntry[]
} {
  const all = [
    { key: TITLE_FIELD, label: definition.structure.titleLabel, type: 'text' as AttributeType },
    ...definition.structure.attributes
      .filter((a) => a.type !== 'images')
      .map((a) => ({ key: a.key, label: a.label, type: a.type }))
  ]
  const criteria = definition.sortCriteria
    ? all.filter((c) => definition.sortCriteria?.includes(c.key))
    : all
  const wanted = definition.defaultSort ?? [{ key: TITLE_FIELD, direction: 'asc' as const }]
  return {
    criteria,
    order: wanted.filter((e) => criteria.some((c) => c.key === e.key)).map((e) => ({ ...e }))
  }
}

/**
 * Finds the attribute that holds the elements' pictures: the first of type `images`.
 *
 * @param definition - the application's definition.
 * @returns its key, or `null` when the structure has none.
 * @example
 * imageKey(definition) // 'images'
 */
export function imageKey(definition: ListDefinition): string | null {
  return definition.structure.attributes.find((a) => a.type === 'images')?.key ?? null
}

/**
 * Lists the pictures of an element.
 *
 * @param element - the element.
 * @param key - the key of its images attribute, or `null`.
 * @returns the image addresses, none when the element has no picture.
 * @example
 * imagesOf(element, 'images') // ['data:image/svg+xml,…']
 */
export function imagesOf(element: ListElement, key: string | null): string[] {
  const value = key ? element.values[key] : undefined
  return Array.isArray(value) ? value : []
}
