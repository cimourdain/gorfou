/**
 * The List page's whole shareable state as one reactive object, reflected in the route's query
 * string. A later List Story adds its own key to `ListState`, `QUERY_KEYS` and the two functions.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `ListState` type, `stateFromQuery`, `stateToQuery` and `useListState`.
 */
import { reactive, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'

/** The state of the List page. */
export interface ListState {
  /** The search text, a regular expression. */
  search: string
}

/**
 * Reads the state from a query string.
 *
 * @param query - the route's query.
 * @returns the state; a missing key takes its default.
 * @example
 * stateFromQuery({ q: 'pay' }) // { search: 'pay' }
 */
export function stateFromQuery(query: LocationQuery): ListState {
  const q = Array.isArray(query.q) ? query.q[0] : query.q
  return { search: q ?? '' }
}

/**
 * Writes the state as a query string, leaving out every default.
 *
 * @param state - the state.
 * @returns the query, `{}` for the default state.
 * @example
 * stateToQuery({ search: 'pay' }) // { q: 'pay' }
 */
export function stateToQuery(state: ListState): Record<string, string> {
  return state.search === '' ? {} : { q: state.search }
}

/**
 * Holds the page's state, read from the route on creation and written back to it on each change
 * (replacing the history entry, so typing doesn't fill it); follows the route when it changes.
 *
 * @returns the reactive state.
 * @example
 * const state = useListState()
 * state.search = '^foo'
 */
export function useListState(): ListState {
  const route = useRoute()
  const router = useRouter()
  const state = reactive<ListState>(stateFromQuery(route.query))
  watch(
    () => ({ ...state }),
    (next) => {
      console.debug('[template] Reflecting the list state in the address')
      void router.replace({ query: stateToQuery(next) })
    }
  )
  watch(
    () => route.query,
    (query) => Object.assign(state, stateFromQuery(query))
  )
  return state
}
