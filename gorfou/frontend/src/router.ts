/**
 * The application's routes, made from its page list: each page has one route, so that a page a
 * repository adds, hides or replaces is added, left out or replaced in the navigation with no other
 * change. A hidden page has no route, and an unknown address leads to the first page left.
 *
 * Routes: Home is `/`; any other page is `/<id>`, such as `/list` and `/about`. The settings page,
 * `/settings`, has one nested route per settings section, `/settings/<id>`, whose `meta.title` is the
 * section's title (for the breadcrumb); `/settings` redirects to the first section shown.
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
import type { PageDefinition, SettingsSectionDefinition } from './entries'
import SettingsBackgroundTask from './pages/SettingsBackgroundTask.vue'
import PresetPage from './pages/PresetPage.vue'

/**
 * Gives the address of a page.
 *
 * @param id - the page's identifier.
 * @returns `/` for `home` and `/<id>` for any other: `/settings` leads to its first section.
 * @example
 * pagePath('list') // '/list'
 */
export function pagePath(id: string): string {
  if (id === 'home') return '/'
  return `/${id}`
}

/**
 * Makes the routes of a page list.
 *
 * @param pages - the pages to show, in order.
 * @param sections - the settings sections to show, in order.
 * @returns the routes: one per page, the settings page's nested routes (one per section, and a
 * redirect from `/settings` to the first), and a catch-all leading to the first page, none without
 * a page.
 * @example
 * pageRoutes([{ id: 'home', title: 'Home', component: HomePage }]).map((route) => route.path)
 * // ['/', '/:pathMatch(.*)*']
 */
export function pageRoutes(
  pages: readonly PageDefinition[],
  sections: readonly SettingsSectionDefinition[] = []
): RouteRecordRaw[] {
  const routes: RouteRecordRaw[] = []
  for (const page of pages) {
    if (page.id === 'settings') {
      // Each section is a nested route, named for the breadcrumb.
      routes.push({
        path: '/settings',
        name: page.id,
        component: page.component,
        redirect: sections[0] ? `/settings/${sections[0].id}` : undefined,
        children: [
          ...sections.map((section) => ({
            path: section.id,
            name: `settings-${section.id}`,
            component: section.component,
            meta: { title: section.title }
          })),
          // Each background task has a subpage of its own.
          ...(sections.some((section) => section.id === 'background-tasks')
            ? [
                {
                  path: 'background-tasks/:key',
                  name: 'settings-background-task',
                  component: SettingsBackgroundTask,
                  meta: { heading: sections.find((s) => s.id === 'background-tasks')?.title }
                }
              ]
            : [])
        ]
      })
      continue
    }
    routes.push({ path: pagePath(page.id), name: page.id, component: page.component })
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
 * @param sections - the settings sections to show, in order.
 * @param history - how addresses are kept; the hash of the window's address by default, which a
 * packaged application can use, tests give a memory history.
 * @returns the router, not yet installed.
 * @example
 * const router = createAppRouter(pages, sections)
 * app.use(router)
 */
export function createAppRouter(
  pages: readonly PageDefinition[],
  sections: readonly SettingsSectionDefinition[] = [],
  history: RouterHistory = createWebHashHistory()
): Router {
  const routes = pageRoutes(pages, sections)
  console.debug(`[template] Creating the router with ${routes.length} route(s)`)
  return createRouter({ history, routes })
}
