/**
 * The application's list definition: the structure of its data, read from `app/data/structure.json`
 * (which the backend reads too), and the fields the search looks in.
 *
 * Exports `list`.
 */
import {
  svgIcon,
  type ElementAction,
  type ListDefinition,
  type ListStructure,
  type SearchMode
} from '@template/frontend'
import structure from '../../data/structure.json'

/** A person: a head above shoulders. */
const PersonIcon = svgIcon('person', [
  'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'M4 21a8 8 0 0 1 16 0'
])

/** The search mode that looks in the owner only. */
const ownerSearch: SearchMode = {
  key: 'owner',
  label: 'Owner',
  icon: PersonIcon,
  fields: ['owner']
}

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
 * The List page's definition: search in the name, or by owner with the second search mode, filter by owner, size, archived
 * and creation date, and one placeholder action, size and
 * archived shown as tags, and two buttons on each element.
 */
export const list: ListDefinition = {
  structure: structure as ListStructure,
  searchedFields: ['title'],
  searchModes: [ownerSearch],
  tags: {
    size: (value) => (typeof value === 'number' ? `${value}Mb` : null),
    archived: (value) => (value === true ? 'archived' : null)
  },
  filters: ['owner', 'size', 'archived', 'created'],
  actions: [logSelection],
  itemActions: [inspect, archive]
}
