/**
 * The template's own pages and settings sections, which a repository adds to, hides or replaces
 * (see `entries.ts`). Their identifiers are stable: a repository names an entry by it.
 *
 * Its pages are `home`, `list`, `settings` and `about`; the application gives `home` its content.
 * Its settings sections are `general`, `presets`, `themes`, `import-export`, `sync`,
 * `notifications`, `background-tasks` and `logs`; the ones whose Story is not done are empty.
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
import SettingsEmptySection from './pages/SettingsEmptySection.vue'
import SettingsGeneral from './pages/SettingsGeneral.vue'
import SettingsNotifications from './pages/SettingsNotifications.vue'
import SettingsBackgroundTasks from './pages/SettingsBackgroundTasks.vue'
import SettingsLogs from './pages/SettingsLogs.vue'
import SettingsImportExport from './pages/SettingsImportExport.vue'
import SettingsThemes from './pages/SettingsThemes.vue'
import SettingsPresets from './pages/SettingsPresets.vue'
import SettingsPage from './pages/SettingsPage.vue'

/** The template's pages, in the order the navigation shows them. */
export const templatePages: readonly PageDefinition[] = Object.freeze([
  { id: 'home', title: 'Home', component: HomePage, icon: HomeIcon },
  { id: 'list', title: 'List', component: ListPage, icon: ListIcon },
  { id: 'settings', title: 'Settings', component: SettingsPage, icon: SettingsIcon },
  { id: 'about', title: 'About', component: AboutPage, icon: AboutIcon }
])

/** The template's settings sections, in the order the Settings navigation shows them. */
export const templateSettingsSections: readonly SettingsSectionDefinition[] = Object.freeze([
  { id: 'general', title: 'General', component: SettingsGeneral },
  { id: 'presets', title: 'Presets', component: SettingsPresets },
  { id: 'themes', title: 'Themes', component: SettingsThemes },
  { id: 'import-export', title: 'Import/Export', component: SettingsImportExport },
  { id: 'sync', title: 'Sync', component: SettingsEmptySection },
  { id: 'notifications', title: 'Notifications', component: SettingsNotifications },
  { id: 'background-tasks', title: 'Background Tasks', component: SettingsBackgroundTasks },
  { id: 'logs', title: 'Logs', component: SettingsLogs }
])
