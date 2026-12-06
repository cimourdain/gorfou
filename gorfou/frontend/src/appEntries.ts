/**
 * The pages and settings sections the application shows, once customized, as the application
 * created by `createTemplateApp` gives them to its components.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `AppEntries` type, `APP_ENTRIES` and `useAppEntries`.
 */
import { inject, type InjectionKey } from 'vue'
import type { PageDefinition, ResolvedMenu, SettingsSectionDefinition } from './entries'

/** The lists the application shows, once customized. */
export interface AppEntries {
  /** The pages, in order. */
  pages: readonly PageDefinition[]
  /** The settings sections, in order. */
  settingsSections: readonly SettingsSectionDefinition[]
  /** The sidebar's menu: the pages of each group. */
  menu: ResolvedMenu
}

/** The key the application provides its lists under. */
export const APP_ENTRIES: InjectionKey<AppEntries> = Symbol('app-entries')

/**
 * Reads, from a component's setup, the pages and settings sections the application shows.
 *
 * @returns the resolved lists.
 * @throws {Error} when called outside an application created by `createTemplateApp`.
 * @example
 * const { pages } = useAppEntries()
 */
export function useAppEntries(): AppEntries {
  const entries = inject(APP_ENTRIES, null)
  if (entries === null) {
    throw new Error('useAppEntries() needs an application created by createTemplateApp().')
  }
  return entries
}
