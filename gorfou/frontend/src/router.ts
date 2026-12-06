/**
 * The application's routes, made from its page list: each page has one route, so that a page a
 * repository adds, hides or replaces is added, left out or replaced in the navigation with no other
 * change. A hidden page has no route, and an unknown address leads to the first page left.
 *
 * Routes: Home is `/`; any other page is `/<id>`, such as `/list` and `/about`; `/settings`
 * redirects to its General sub-page, `/settings/general`, whose route titles it `General` (a
 * route's `meta.title`) for the breadcrumb.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `pagePath`, `pageRoutes` and `createAppRouter`.
 */
import {
  createRouter,
  createWebHashHistory,
  type RouteRecordRaw,
  type Router,
  type RouterHistory
} from 'vue-router'
import type { PageDefinition } from './entries'
import PresetPage from './pages/PresetPage.vue'

/**
 * Gives the address of a page.
 *
 * @param id - the page's identifier.
 * @returns `/` for `home`, `/settings/general` for `settings` and `/<id>` for any other.
 * @example
 * pagePath('list') // '/list'
 */
export function pagePath(id: string): string {
  if (id === 'home') return '/'
  if (id === 'settings') return '/settings/general'
  return `/${id}`
}

/**
 * Makes the routes of a page list.
 *
 * @param pages - the pages to show, in order.
 * @returns the routes: one per page, the `/settings` redirect when there is a settings page, and
 * a catch-all leading to the first page, none without a page.
 * @example
 * pageRoutes([{ id: 'home', title: 'Home', component: HomePage }]).map((route) => route.path)
 * // ['/', '/:pathMatch(.*)*']
 */
export function pageRoutes(pages: readonly PageDefinition[]): RouteRecordRaw[] {
  const routes: RouteRecordRaw[] = []
  for (const page of pages) {
    if (page.id === 'settings') {
      routes.push({ path: '/settings', redirect: pagePath('settings') })
    }
    // The settings' sub-page is named for the breadcrumb.
    const meta = page.id === 'settings' ? { title: 'General' } : undefined
    routes.push({ path: pagePath(page.id), name: page.id, component: page.component, meta })
    if (page.id === 'list') {
      // The presets of the List page: each one has a page of its own.
      routes.push(
        { path: '/list/presets', redirect: pagePath('list'), meta: { title: 'Presets' } },
        { path: '/list/presets/:id', name: 'list-preset', component: PresetPage }
      )
    }
  }
  const [first] = pages
  if (first) routes.push({ path: '/:pathMatch(.*)*', redirect: pagePath(first.id) })
  return routes
}

/**
 * Creates the router of an application.
 *
 * @param pages - the pages to show, in order.
 * @param history - how addresses are kept; the hash of the window's address by default, which a
 * packaged application can use, tests give a memory history.
 * @returns the router, not yet installed.
 * @example
 * const router = createAppRouter(pages)
 * app.use(router)
 */
export function createAppRouter(
  pages: readonly PageDefinition[],
  history: RouterHistory = createWebHashHistory()
): Router {
  const routes = pageRoutes(pages)
  console.debug(`[template] Creating the router with ${routes.length} route(s)`)
  return createRouter({ history, routes })
}
