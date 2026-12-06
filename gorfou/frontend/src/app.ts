/**
 * Starts the application: resolves its pages and settings sections from the template's and the
 * repository's customization, creates the Vue application with the template's shell and the router
 * of its pages, and gives every component the resolved lists, which `useAppEntries` reads.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `StartedApp` type, `createTemplateApp` and `startApp`.
 */
import { createApp, type App } from 'vue'
import type { Router, RouterHistory } from 'vue-router'
import { APP_ENTRIES, type AppEntries } from './appEntries'
import { LIST_DEFINITION } from './list/definition'
import { createListSession, LIST_SESSION, type ListSession } from './list/presets'
import { resolveEntries, resolveMenu, type AppCustomization } from './entries'
import { createAppRouter } from './router'
import { createSecurityStore, SECURITY_STORE, type SecurityStore } from './securityStore'
import { createTasksStore, TASKS_STORE, type TasksStore } from './tasksStore'
import { createUpdateStore, UPDATE_STORE, type UpdateStore } from './updateStore'
import identity from '../../../app.identity.json' with { type: 'json' }
import { createSyncStore, SYNC_STORE, type SyncStore } from './syncStore'
import { createThemeStore, THEME_STORE, type ThemeStore } from './themeStore'
import { createSidebar, SIDEBAR } from './sidebar'
import { templatePages, templateSettingsSections } from './templateEntries'
import TemplateShell from './TemplateShell.vue'

/** The application created by `createTemplateApp`, with the lists it shows. */
export interface StartedApp extends AppEntries {
  /** The Vue application, not mounted. */
  app: App
  /** Its router, installed on the application. */
  router: Router
  /** The List page's presets and remembered state. */
  session: ListSession
  /** The themes and the one in use. */
  themeStore: ThemeStore
  /** The background tasks' state. */
  tasks: TasksStore
  /** The sync's state. */
  sync: SyncStore
  /** The updates' state. */
  updates: UpdateStore
  /** The password protection: nothing renders while the data is locked. */
  security: SecurityStore
}

/**
 * Creates the application from the template's lists and the repository's customization, without
 * mounting it.
 *
 * @param customization - what the repository adds, hides or replaces.
 * @param history - how the router keeps addresses: the window's hash by default.
 * @returns the Vue application, its router and the lists it shows.
 * @throws {AppEntryError} when the customization can't be applied, such as one naming an unknown
 * identifier.
 * @example
 * const { app, pages } = createTemplateApp({ pages: { hide: ['home'] } })
 */
export function createTemplateApp(
  customization: AppCustomization = {},
  history?: RouterHistory
): StartedApp {
  console.debug('[template] Creating the application')
  const pages = Object.freeze(resolveEntries('page', templatePages, customization.pages))
  const entries: AppEntries = Object.freeze({
    pages,
    settingsSections: Object.freeze(
      resolveEntries('settings section', templateSettingsSections, customization.settingsSections)
    ),
    menu: Object.freeze(resolveMenu(pages, customization.menu))
  })
  const router = createAppRouter(entries.pages, entries.settingsSections, history)
  const app = createApp(TemplateShell)
  app.provide(APP_ENTRIES, entries)
  const themeStore = createThemeStore(customization.themes, customization.themeExtension)
  app.provide(THEME_STORE, themeStore)
  const security = createSecurityStore()
  app.provide(SECURITY_STORE, security)
  const tasks = createTasksStore()
  app.provide(TASKS_STORE, tasks)
  const sync = createSyncStore()
  app.provide(SYNC_STORE, sync)
  const updates = createUpdateStore(identity.repository)
  app.provide(UPDATE_STORE, updates)
  const sidebar = createSidebar()
  const session = createListSession(sidebar)
  app.provide(SIDEBAR, sidebar)
  app.provide(LIST_SESSION, session)
  if (customization.list) app.provide(LIST_DEFINITION, customization.list)
  app.use(router)
  return { app, router, session, themeStore, security, tasks, sync, updates, ...entries }
}

/**
 * Creates the application and mounts it on the page: what the entry point, `src/main.ts`, calls.
 *
 * @param customization - what the repository adds, hides or replaces.
 * @param selector - the element the application is mounted on.
 * @returns the mounted application and the lists it shows.
 * @throws {AppEntryError} when the customization can't be applied, after logging it.
 * @example
 * startApp({ pages: { add: [{ id: 'reports', title: 'Reports', component: ReportsPage }] } })
 */
export function startApp(customization: AppCustomization = {}, selector = '#app'): StartedApp {
  try {
    const started = createTemplateApp(customization)
    started.app.mount(selector)
    // The saved presets and themes are encrypted: they load once the data is unlocked.
    void started.security.refresh().then(() => started.security.whenUnlocked()).then(() => {
      void started.session.load()
      void started.themeStore.load()
      void started.tasks.start()
      void started.sync.start()
      void started.updates.start()
    })
    console.info(`[template] The application started with ${started.pages.length} page(s)`)
    return started
  } catch (error) {
    console.error('[template] The application could not start:', error)
    throw error
  }
}
