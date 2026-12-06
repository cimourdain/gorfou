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

/** A placeholder item action: logs which element it ran on, and skips an archived one. */
const archive: ElementAction = {
  key: 'archive',
  label: 'Archive',
  run: async (elements) => {
    console.info(`[application] Archiving ${elements.length} element(s)`)
    const archived = elements.filter((e) => e.values.archived === true)
    return { skipped: archived.map((e) => ({ id: e.id, reason: 'already archived' })) }
  }
}

/** A placeholder item action: logs which element it ran on and changes nothing. */
const inspect: ElementAction = {
  key: 'inspect',
  label: 'Details',
  run: async (elements) => {
    console.info(`[application] Details of ${elements.length} element(s)`)
    return {}
  }
}

/**
 * The List page's definition: search in the name and the owner, filter by owner, size, archived
 * and creation date, and one placeholder action, size and
 * archived shown as tags, and two buttons on each element.
 */
export const list: ListDefinition = {
  structure: structure as ListStructure,
  searchedFields: ['title', 'owner'],
  tags: {
    size: (value) => (typeof value === 'number' ? `${value}Mb` : null),
    archived: (value) => (value === true ? 'archived' : null)
  },
  filters: ['owner', 'size', 'archived', 'created'],
  actions: [logSelection],
  itemActions: [inspect, archive]
}
