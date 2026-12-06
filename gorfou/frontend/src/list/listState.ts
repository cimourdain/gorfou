/**
 * The List page's whole shareable state as one reactive object, reflected in the route's query
 * string. A later List Story adds its own key to `ListState` and to the two functions.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `ListState` and `ListDefaults` types, `defaultsOf`, `stateFromQuery`,
 * `stateToQuery` and `useListState`.
 */
import { reactive, toRaw, watch } from 'vue'
import { isSet } from './filter'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'
import { useListSession } from './presets'
import {
  sortSettings,
  VIEW_MODES,
  viewSettings,
  type FilterState,
  type FilterValue,
  DEFAULT_SEARCH_MODE,
  type ListDefinition,
  type SortEntry,
  type ViewMode
} from './definition'

/** The state of the List page. */
export interface ListState {
  /** The search text, a regular expression. */
  search: string
  /** The key of the search mode; the default mode when missing or unknown. */
  mode?: string
  /** The layout. */
  view: ViewMode
  /** The keys of the shown attributes. */
  visible: string[]
  /** The filters set. */
  filters: FilterState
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
 * defaultsOf(null) // { search: '', view: 'grid', visible: [], filters: {}, sort: [title asc] }
 */
export function defaultsOf(definition: ListDefinition | null): ListDefaults {
  if (!definition)
    return {
      search: '',
      view: 'grid',
      visible: [],
      filters: {},
      sort: [{ key: 'title', direction: 'asc' }]
    }
  const { mode, visible } = viewSettings(definition)
  return {
    search: '',
    mode: DEFAULT_SEARCH_MODE,
    view: mode,
    visible: [...visible],
    filters: {},
    sort: sortSettings(definition).order
  }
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
 * Reads the filters written as JSON in the address; anything malformed, unknown or empty is
 * ignored.
 *
 * @param text - the query's value.
 * @param keys - the accepted attributes; all when missing.
 * @returns the filters.
 * @example
 * parseFilters('{"size":{"min":"2","max":""}}') // { size: { min: '2', max: '' } }
 */
function parseFilters(text: string, keys?: readonly string[]): FilterState {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return {}
  }
  const strings = (v: unknown): v is string[] =>
    Array.isArray(v) && v.every((s) => typeof s === 'string')
  const filters: FilterState = {}
  if (typeof raw !== 'object' || raw === null) return filters
  for (const [key, group] of Object.entries(raw)) {
    if (keys && !keys.includes(key)) continue
    const g = group as Record<string, unknown>
    const value: FilterValue | null =
      typeof g?.min === 'string' && typeof g?.max === 'string'
        ? { min: g.min, max: g.max }
        : strings(g?.include) && strings(g?.exclude)
          ? { include: g.include, exclude: g.exclude }
          : null
    if (value && isSet(value)) filters[key] = value
  }
  return filters
}

/**
 * Reads the state from a query string. An unknown view or attribute is ignored.
 *
 * @param query - the route's query.
 * @param defaults - what a missing key takes.
 * @param known - the attribute keys that can be shown; every key is accepted when missing.
 * @param filterKeys - the attributes that can be filtered; all when missing.
 * @param sortKeys - the fields that can be sorted; every field is accepted when missing.
 * @returns the state.
 * @example
 * stateFromQuery({ q: 'pay' }, defaultsOf(null)).search // 'pay'
 */
export function stateFromQuery(
  query: LocationQuery,
  defaults: ListDefaults = defaultsOf(null),
  known?: readonly string[],
  sortKeys?: readonly string[],
  filterKeys?: readonly string[]
): ListState {
  const view = first(query.view)
  const attributes = first(query.attrs)
  const sort = first(query.sort)
  const filters = first(query.filters)
  return {
    search: first(query.q) ?? defaults.search,
    mode: first(query.mode) ?? defaults.mode,
    view: VIEW_MODES.includes(view as ViewMode) ? (view as ViewMode) : defaults.view,
    visible:
      attributes === undefined
        ? [...defaults.visible]
        : attributes.split(',').filter((k) => k !== '' && (!known || known.includes(k))),
    filters: filters === undefined ? {} : parseFilters(filters, filterKeys),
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
  if (state.mode !== defaults.mode && state.mode) query.mode = state.mode
  if (state.view !== defaults.view) query.view = state.view
  if (state.visible.join(',') !== defaults.visible.join(',')) query.attrs = state.visible.join(',')
  const active = Object.fromEntries(Object.entries(state.filters).filter(([, g]) => isSet(g)))
  if (Object.keys(active).length > 0) query.filters = JSON.stringify(active)
  const written = (order: SortEntry[]) => order.map((e) => `${e.key}:${e.direction}`).join(',')
  if (written(state.sort) !== written(defaults.sort)) query.sort = written(state.sort)
  return query
}

/**
 * Holds the page's state, read from the route on creation and written back to it on each change
 * (replacing the history entry, so typing doesn't fill it); follows the route when it changes.
 *
 * @param definition - the application's definition, which gives the defaults.
 * @param presetId - the preset the page shows: without an address query the state starts from the
 * preset's, and never touches the List page's own remembered state. Without it, it starts from the
 * List page's own remembered state.
 * @returns the reactive state.
 * @example
 * const state = useListState(definition)
 * state.search = '^foo'
 */
export function useListState(
  definition: ListDefinition | null = null,
  presetId: string | null = null
): ListState {
  const route = useRoute()
  const router = useRouter()
  const defaults = defaultsOf(definition)
  const known = definition ? viewSettings(definition).attributes.map((a) => a.key) : undefined
  const sortKeys = definition ? sortSettings(definition).criteria.map((c) => c.key) : undefined
  const filterKeys = definition?.filters
  const session = useListSession()
  const fromQuery = Object.keys(route.query).length > 0
  const remembered = presetId
    ? session?.presets.value.find((p) => p.id === presetId)?.state
    : session?.memory.list
  const state = reactive<ListState>(
    fromQuery || !remembered
      ? stateFromQuery(route.query, defaults, known, sortKeys, filterKeys)
      : structuredClone(JSON.parse(JSON.stringify(remembered)))
  )
  // A preset that finishes loading after the page opened gives its state, unless the user began.
  if (presetId && !fromQuery && !remembered && session) {
    const stop = watch(
      () => session.presets.value.find((p) => p.id === presetId)?.state,
      (preset) => {
        if (!preset) return
        Object.assign(state, structuredClone(JSON.parse(JSON.stringify(preset))))
        stop()
      }
    )
  }
  // Our own address changes come back through the route: they must not overwrite newer input.
  let pending = 0
  watch(
    () => ({
      ...state,
      visible: [...state.visible],
      filters: structuredClone(toRaw(state.filters)),
      sort: state.sort.map((e) => ({ ...e }))
    }),
    (next) => {
      console.debug('[template] Reflecting the list state in the address')
      if (!presetId && session)
        session.memory.list = structuredClone(JSON.parse(JSON.stringify(next)))
      pending++
      void router.replace({ query: stateToQuery(next, defaults) }).finally(() => pending--)
    }
  )
  watch(
    () => route.query,
    (query) => {
      if (pending === 0)
        Object.assign(state, stateFromQuery(query, defaults, known, sortKeys, filterKeys))
    }
  )
  return state
}
