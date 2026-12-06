/**
 * The application's list definition: the structure of its data, read from `app/data/structure.json`
 * (which the backend reads too), and the fields the search looks in.
 *
 * Exports `list`.
 */
import type { ElementAction, ListDefinition, ListStructure } from '@template/frontend'
import structure from '../../data/structure.json'

/** A placeholder action: logs how many elements are selected and changes nothing. */
const logSelection: ElementAction = {
  key: 'log-selection',
  label: 'Log the selection',
  run: async (elements) => {
    console.info(`[application] ${elements.length} element(s) selected`)
    return {}
  }
}

/**
 * The List page's definition: search in the name and the owner, filter by owner, size, archived
 * and creation date, and one placeholder action, and size and
 * archived shown as tags.
 */
export const list: ListDefinition = {
  structure: structure as ListStructure,
  searchedFields: ['title', 'owner'],
  tags: {
    size: (value) => (typeof value === 'number' ? `${value}Mb` : null),
    archived: (value) => (value === true ? 'archived' : null)
  },
  filters: ['owner', 'size', 'archived', 'created'],
  actions: [logSelection]
}
