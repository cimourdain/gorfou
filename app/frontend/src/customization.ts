/**
 * The application's pages and settings sections: what it adds to the template's lists, and which of
 * the template's it hides or replaces, each named by its identifier (see the "Frontend extension
 * point" of docs/en/contributing/architecture.md). An unknown identifier stops the application with
 * an error naming the template's.
 *
 * Here the menu lists Home and List at the top, Settings and About fixed at the bottom, and the
 * template's empty `home` page shows the starter screen. For instance, a customization can
 * also add pages and settings sections:
 *
 * ```ts
 * export const customization: AppCustomization = {
  list,
 *   pages: {
 *     add: [{ id: 'reports', title: 'Reports', component: ReportsPage }],
 *     replace: { home: { component: MyHomePage } }
 *   },
 *   settingsSections: { add: [{ id: 'account', title: 'Account', component: AccountSection }] }
 * }
 * ```
 *
 * Exports `customization`.
 */
import type { AppCustomization } from '@template/frontend'
import { list } from './list'
import AboutPage from './pages/AboutPage.vue'
import StarterPage from './pages/StarterPage.vue'
import { themeExtension } from './themeExtension'
import { themes } from './themes'

/** The application's menu, and its changes to the template's lists: its content of the home page. */
export const customization: AppCustomization = {
  list,
  themes,
  themeExtension,
  menu: { top: ['home', 'list'], bottom: ['settings', 'about'] },
  pages: {
    replace: { home: { component: StarterPage }, about: { component: AboutPage } }
  },
  settingsSections: {}
}
