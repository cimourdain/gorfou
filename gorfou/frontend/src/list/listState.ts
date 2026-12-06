/**
 * The List page's whole shareable state as one reactive object, reflected in the route's query
 * string. A later List Story adds its own key to `ListState` and to the two functions.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `ListState` and `ListDefaults` types, `defaultsOf`, `stateFromQuery`,
 * `stateToQuery` and `useListState`.
 */
import { reactive, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'
import {
  sortSettings,
  VIEW_MODES,
  viewSettings,
  type ListDefinition,
  type SortEntry,
  type ViewMode
} from './definition'

/** The state of the List page. */
export interface ListState {
  /** The search text, a regular expression. */
  search: string
  /** The layout. */
  view: ViewMode
  /** The keys of the shown attributes. */
  visible: string[]
  /** The sort order. */
  sort: SortEntry[]
}

/** The state a page starts from, which the address leaves out. */
export type ListDefaults = ListState

/**
 * Gives the state a definition starts from.
 *
 * @param definition - the application's definition, or `null` for none.
 * @returns the default state.
 * @example
 * defaultsOf(null) // { search: '', view: 'grid', visible: [], sort: [title asc] }
 */
export function defaultsOf(definition: ListDefinition | null): ListDefaults {
  if (!definition)
    return { search: '', view: 'grid', visible: [], sort: [{ key: 'title', direction: 'asc' }] }
  const { mode, visible } = viewSettings(definition)
  return { search: '', view: mode, visible: [...visible], sort: sortSettings(definition).order }
}

/**
 * Reads the first value of a query key.
 *
 * @param value - the query's value.
 * @returns the string, or `undefined`.
 * @example
 * first(['a', 'b']) // 'a'
 */
function first(value: LocationQuery[string] | undefined): string | undefined {
  const one = Array.isArray(value) ? value[0] : value
  return one ?? undefined
}

/**
 * Reads a sort order written as `key:asc,key:desc`; an entry that is malformed, unknown or repeated
 * is ignored.
 *
 * @param text - the query's value.
 * @param keys - the accepted fields; all when missing.
 * @returns the order.
 * @example
 * parseSort('size:desc,title:asc') // [{ key: 'size', direction: 'desc' }, ...]
 */
function parseSort(text: string, keys?: readonly string[]): SortEntry[] {
  const order: SortEntry[] = []
  for (const part of text.split(',')) {
    const [key, direction] = part.split(':')
    if (!key || (direction !== 'asc' && direction !== 'desc')) continue
    if ((keys && !keys.includes(key)) || order.some((e) => e.key === key)) continue
    order.push({ key, direction })
  }
  return order
}

/**
 * Reads the state from a query string. An unknown view or attribute is ignored.
 *
 * @param query - the route's query.
 * @param defaults - what a missing key takes.
 * @param known - the attribute keys that can be shown; every key is accepted when missing.
 * @param sortKeys - the fields that can be sorted; every field is accepted when missing.
 * @returns the state.
 * @example
 * stateFromQuery({ q: 'pay' }, defaultsOf(null)).search // 'pay'
 */
export function stateFromQuery(
  query: LocationQuery,
  defaults: ListDefaults = defaultsOf(null),
  known?: readonly string[],
  sortKeys?: readonly string[]
): ListState {
  const view = first(query.view)
  const attributes = first(query.attrs)
  const sort = first(query.sort)
  return {
    search: first(query.q) ?? defaults.search,
    view: VIEW_MODES.includes(view as ViewMode) ? (view as ViewMode) : defaults.view,
    visible:
      attributes === undefined
        ? [...defaults.visible]
        : attributes.split(',').filter((k) => k !== '' && (!known || known.includes(k))),
    sort: sort === undefined ? defaults.sort.map((e) => ({ ...e })) : parseSort(sort, sortKeys)
  }
}

/**
 * Writes the state as a query string, leaving out every default.
 *
 * @param state - the state.
 * @param defaults - the values to leave out.
 * @returns the query, `{}` for the default state.
 * @example
 * stateToQuery({ ...defaultsOf(null), search: 'pay' }, defaultsOf(null)) // { q: 'pay' }
 */
export function stateToQuery(state: ListState, defaults: ListDefaults): Record<string, string> {
  const query: Record<string, string> = {}
  if (state.search !== defaults.search) query.q = state.search
  if (state.view !== defaults.view) query.view = state.view
  if (state.visible.join(',') !== defaults.visible.join(',')) query.attrs = state.visible.join(',')
  const written = (order: SortEntry[]) => order.map((e) => `${e.key}:${e.direction}`).join(',')
  if (written(state.sort) !== written(defaults.sort)) query.sort = written(state.sort)
  return query
}

/**
 * Holds the page's state, read from the route on creation and written back to it on each change
 * (replacing the history entry, so typing doesn't fill it); follows the route when it changes.
 *
 * @param definition - the application's definition, which gives the defaults.
 * @returns the reactive state.
 * @example
 * const state = useListState(definition)
 * state.search = '^foo'
 */
export function useListState(definition: ListDefinition | null = null): ListState {
  const route = useRoute()
  const router = useRouter()
  const defaults = defaultsOf(definition)
  const known = definition ? viewSettings(definition).attributes.map((a) => a.key) : undefined
  const sortKeys = definition ? sortSettings(definition).criteria.map((c) => c.key) : undefined
  const state = reactive<ListState>(stateFromQuery(route.query, defaults, known, sortKeys))
  // Our own address changes come back through the route: they must not overwrite newer input.
  let pending = 0
  watch(
    () => ({ ...state, visible: [...state.visible], sort: state.sort.map((e) => ({ ...e })) }),
    (next) => {
      console.debug('[template] Reflecting the list state in the address')
      pending++
      void router.replace({ query: stateToQuery(next, defaults) }).finally(() => pending--)
    }
  )
  watch(
    () => route.query,
    (query) => {
      if (pending === 0) Object.assign(state, stateFromQuery(query, defaults, known, sortKeys))
    }
  )
  return state
}
