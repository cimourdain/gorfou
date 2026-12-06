/**
 * The template's own pages and settings sections, which a repository adds to, hides or replaces
 * (see `entries.ts`). Their identifiers are stable: a repository names an entry by it.
 *
 * Its pages are `home`, `list`, `settings` and `about`, all empty until their own Story fills them
 * in; the application gives `home` its content. It has no settings section yet.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `templatePages` and `templateSettingsSections`.
 */
import type { PageDefinition, SettingsSectionDefinition } from './entries'
import { AboutIcon, HomeIcon, ListIcon, SettingsIcon } from './icons'
import AboutPage from './pages/AboutPage.vue'
import HomePage from './pages/HomePage.vue'
import ListPage from './pages/ListPage.vue'
import SettingsPage from './pages/SettingsPage.vue'

/** The template's pages, in the order the navigation shows them. */
export const templatePages: readonly PageDefinition[] = Object.freeze([
  { id: 'home', title: 'Home', component: HomePage, icon: HomeIcon },
  { id: 'list', title: 'List', component: ListPage, icon: ListIcon },
  { id: 'settings', title: 'Settings', component: SettingsPage, icon: SettingsIcon },
  { id: 'about', title: 'About', component: AboutPage, icon: AboutIcon }
])

/** The template's settings sections, in the order the navigation shows them. None yet. */
export const templateSettingsSections: readonly SettingsSectionDefinition[] = Object.freeze([])
