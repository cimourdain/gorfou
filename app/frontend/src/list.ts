/**
 * The application's list definition: the structure of its data, read from `app/data/structure.json`
 * (which the backend reads too), and the fields the search looks in.
 *
 * Exports `list`.
 */
import type { ListDefinition, ListStructure } from '@template/frontend'
import structure from '../../data/structure.json'

/** The List page's definition: search in the name and the owner, filter by owner, size, archived and creation date. */
export const list: ListDefinition = {
  structure: structure as ListStructure,
  searchedFields: ['title', 'owner'],
  filters: ['owner', 'size', 'archived', 'created']
}
