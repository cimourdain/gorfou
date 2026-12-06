/**
 * The breadcrumb of a route: the pages above the current one, then the current one. Home comes
 * first, when the application has one. Every item but the last leads to its page; the last is the
 * current page.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `Crumb` type and `breadcrumbOf`.
 */
import type { PageDefinition } from './entries'

/** One item of the breadcrumb. */
export interface Crumb {
  /** What it shows. */
  title: string
  /** The address it leads to. */
  to: string
}

/**
 * Makes the title of a route's sub-page from its address segment when the route names none.
 *
 * @param segment - the address segment, such as `general`.
 * @returns the segment with a capital letter and dashes as spaces, such as `General`.
 * @example
 * segmentTitle('dark-mode') // 'Dark mode'
 */
function segmentTitle(segment: string): string {
  const words = segment.replace(/-/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Builds the breadcrumb of an address.
 *
 * @param path - the current route's address, such as `/settings/general`.
 * @param pages - the pages of the application, in order.
 * @param titleOf - the title a route gives its address, if any, such as `General` for
 * `/settings/general`.
 * @returns the items, from the first to the current page: `Home`, then one per address segment,
 * the page's own title for the first segment. Only `Home` on the home page, and none for an address
 * of no page.
 * @example
 * breadcrumbOf('/settings/general', pages, () => undefined)
 * // [{ title: 'Home', to: '/' }, { title: 'Settings', to: '/settings' }, { title: 'General', to: '/settings/general' }]
 */
export function breadcrumbOf(
  path: string,
  pages: readonly PageDefinition[],
  titleOf: (path: string) => string | undefined
): Crumb[] {
  const segments = path.split('/').filter(Boolean)
  const home = pages.find((page) => page.id === 'home')
  const crumbs: Crumb[] = []
  if (home) crumbs.push({ title: home.title, to: '/' })
  if (segments.length === 0) return crumbs
  const first = pages.find((page) => page.id === segments[0])
  if (!first) return []
  segments.forEach((segment, index) => {
    const to = `/${segments.slice(0, index + 1).join('/')}`
    const title = index === 0 ? first.title : (titleOf(to) ?? segmentTitle(segment))
    crumbs.push({ title, to })
  })
  return crumbs
}
