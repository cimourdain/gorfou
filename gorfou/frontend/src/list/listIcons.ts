/**
 * The icons of the List page's toolbar, drawn like the sidebar's (see `icons.ts`): the funnel of the
 * Filter menu, the arrows of the Sort menu, the eye of the View menu, the floppy disk of the preset
 * buttons, the broom of Reset and the bin of Delete preset.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `SearchIcon`, `FilterIcon`, `SortIcon`, `ViewIcon`, `SaveIcon`, `BroomIcon` and `TrashIcon`.
 */
import { svgIcon } from '../icons'

/** A magnifying glass. */
export const SearchIcon = svgIcon('search', [
  'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z',
  'M21 21l-4.3-4.3'
])
/** A funnel. */
export const FilterIcon = svgIcon('filter', ['M3 4h18l-7 8.5V19l-4 2v-8.5z'])
/** Two arrows, up and down. */
export const SortIcon = svgIcon('sort', ['M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4'])
/** An eye. */
export const ViewIcon = svgIcon('view', [
  'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z',
  'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'
])
/** A floppy disk. */
export const SaveIcon = svgIcon('save', [
  'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z',
  'M17 21v-8H7v8M7 3v5h8'
])
/** A broom. */
export const BroomIcon = svgIcon('broom', [
  'M19.4 4.6l-7.3 7.3',
  'M12.1 11.9l1.6 1.6',
  'M10.6 10.4c-2.6-.4-5.1.9-6.1 3.4L3 17.5c-.4 1 .3 2 1.3 2.1l4 .6c.9.1 1.8-.3 2.3-1.1l1.8-2.9',
  'M7.5 15.5l1.5 2.5'
])
/** A bin. */
export const TrashIcon = svgIcon('trash', [
  'M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6'
])
