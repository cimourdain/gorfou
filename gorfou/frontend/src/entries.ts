/**
 * The lists the application is built from, its pages and its settings sections, and how a
 * repository customizes the template's: it adds its own entries, and hides or replaces any of the
 * template's, each named by its stable identifier. A mistake, such as an unknown identifier, fails
 * with an `AppEntryError` that says what to fix.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `AppEntry`, `PageDefinition`, `SettingsSectionDefinition`, `EntryCustomization`,
 * `MenuDefinition`, `ResolvedMenu` and `AppCustomization` types, `AppEntryError`, `resolveEntries`
 * and `resolveMenu`.
 */
import type { Component } from 'vue'
import type { ListDefinition } from './list/definition'
import type { AppTheme, ThemeExtension } from './theme'

/** What every page and settings section has. */
export interface AppEntry {
  /**
   * Its stable identifier: lowercase letters, digits and dashes, starting with a letter. A
   * repository names a template entry by it, so the template never changes one.
   */
  id: string
  /** Its title, as the navigation shows it. */
  title: string
  /** The component it displays. */
  component: Component
  /**
   * Its icon in the sidebar: a component drawing an SVG in the text's color (see `svgIcon` of
   * `icons.ts`). A page without one gets a circle.
   */
  icon?: Component
}

/** A page of the application. */
export type PageDefinition = AppEntry

/** A section of the application's settings. */
export type SettingsSectionDefinition = AppEntry

/** How a repository changes one of the template's lists. Every field is optional. */
export interface EntryCustomization<T extends AppEntry> {
  /** The repository's own entries, shown after the template's, in this order. */
  add?: T[]
  /** The identifiers of the template's entries not to show. */
  hide?: string[]
  /**
   * By the identifier of a template entry, what replaces its fields: the entry keeps its
   * identifier and its place.
   */
  replace?: Record<string, Partial<Omit<T, 'id'>>>
}

/**
 * The sidebar's menu: which pages it lists, in which order and in which group. A page is named by
 * its identifier, the template's or the repository's. A page left out has its route but no entry.
 */
export interface MenuDefinition {
  /** The pages of the top group, in order. */
  top: string[]
  /** The pages of the bottom group, fixed at the bottom of the sidebar, in order. */
  bottom?: string[]
}

/** The menu once resolved: the pages of each group, in order. */
export interface ResolvedMenu {
  /** The pages of the top group. */
  top: readonly PageDefinition[]
  /** The pages of the bottom group. */
  bottom: readonly PageDefinition[]
}

/** Everything a repository changes in the template's lists. */
export interface AppCustomization {
  /** What the List page needs: the structure of the data and the list's definition. */
  list?: ListDefinition
  /** The sidebar's menu; without it, every page in order, Settings and About at the bottom. */
  menu?: MenuDefinition
  /** The changes to the template's pages. */
  pages?: EntryCustomization<PageDefinition>
  /** The application's own themes, listed after the template's. */
  themes?: readonly AppTheme[]
  /** The application's own tokens, overrides and style rules for the themes. */
  themeExtension?: ThemeExtension
  /** The changes to the template's settings sections. */
  settingsSections?: EntryCustomization<SettingsSectionDefinition>
}

/** A customization the template can't apply, such as one naming an unknown identifier. */
export class AppEntryError extends Error {
  override name = 'AppEntryError'
}

const ID_PATTERN = /^[a-z][a-z0-9-]*$/

/**
 * Applies a repository's customization to one of the template's lists: hides, then replaces, then
 * adds. Neither argument is changed.
 *
 * @param kind - what the list holds, for the error messages, such as `'page'`.
 * @param base - the template's entries.
 * @param customization - the repository's changes, if any.
 * @returns the entries to show, in order.
 * @throws {AppEntryError} when an identifier to hide or replace is not one of the template's, an
 * identifier is both hidden and replaced, an added identifier is already used, or an added
 * identifier is not a valid one.
 * @example
 * resolveEntries('page', [home, about], { hide: ['about'], add: [reports] }) // [home, reports]
 */
export function resolveEntries<T extends AppEntry>(
  kind: string,
  base: readonly T[],
  customization: EntryCustomization<T> = {}
): T[] {
  const { add = [], hide = [], replace = {} } = customization
  console.debug(
    `[template] Resolving the ${kind} list: ${base.length} from the template, ` +
      `${add.length} added, ${hide.length} hidden, ${Object.keys(replace).length} replaced`
  )
  const known = base.map((entry) => entry.id)

  /**
   * Fails when an identifier is not one of the template's.
   *
   * @param id - the identifier to check.
   * @param field - the customization field naming it, for the message.
   * @returns nothing.
   * @throws {AppEntryError} when the template has no entry of that identifier.
   * @example
   * requireKnown('abuot', 'hide')
   */
  const requireKnown = (id: string, field: string): void => {
    if (!known.includes(id)) {
      const list = known.length > 0 ? known.map((name) => `"${name}"`).join(', ') : 'none'
      throw new AppEntryError(
        `Unknown ${kind} "${id}" in "${field}": the template's ${kind} identifiers are ${list}.`
      )
    }
  }

  for (const id of hide) requireKnown(id, 'hide')
  for (const id of Object.keys(replace)) {
    requireKnown(id, 'replace')
    if (hide.includes(id)) {
      throw new AppEntryError(`The ${kind} "${id}" is both hidden and replaced: keep only one.`)
    }
  }

  const used = new Set(known)
  for (const entry of add) {
    if (!ID_PATTERN.test(entry.id)) {
      throw new AppEntryError(
        `Invalid ${kind} identifier "${entry.id}" in "add": use lowercase letters, digits and ` +
          'dashes, starting with a letter.'
      )
    }
    if (used.has(entry.id)) {
      const hint = known.includes(entry.id) ? ` To change the template's, use "replace".` : ''
      throw new AppEntryError(`The ${kind} "${entry.id}" in "add" already exists.${hint}`)
    }
    used.add(entry.id)
  }

  const resolved = [
    ...base
      .filter((entry) => !hide.includes(entry.id))
      .map((entry) => ({ ...entry, ...replace[entry.id], id: entry.id })),
    ...add.map((entry) => ({ ...entry }))
  ]
  console.debug(`[template] The ${kind} list: ${resolved.map((entry) => entry.id).join(', ')}`)
  return resolved
}

/** The pages the sidebar fixes at the bottom when the repository declares no menu. */
const DEFAULT_BOTTOM = ['settings', 'about']

/**
 * Resolves the sidebar's menu against the pages of the application.
 *
 * @param pages - the resolved page list.
 * @param menu - the repository's menu, if any.
 * @returns the pages of each group, in the menu's order. Without a menu, every page in order, with
 * Settings and About in the bottom group.
 * @throws {AppEntryError} when the menu names a page the application does not have (the message
 * lists the identifiers it has), or names one twice.
 * @example
 * resolveMenu(pages, { top: ['home', 'list'], bottom: ['settings', 'about'] })
 */
export function resolveMenu(pages: readonly PageDefinition[], menu?: MenuDefinition): ResolvedMenu {
  const byId = new Map(pages.map((page) => [page.id, page]))
  const declared = menu ?? {
    top: pages.map((page) => page.id).filter((id) => !DEFAULT_BOTTOM.includes(id)),
    bottom: DEFAULT_BOTTOM.filter((id) => byId.has(id))
  }
  console.debug(
    `[template] Resolving the menu: ${declared.top.length} top, ${declared.bottom?.length ?? 0} bottom`
  )
  const seen = new Set<string>()
  const resolve = (group: string, ids: readonly string[]): PageDefinition[] =>
    ids.map((id) => {
      const page = byId.get(id)
      if (!page) {
        const list = pages.length > 0 ? pages.map((entry) => `"${entry.id}"`).join(', ') : 'none'
        throw new AppEntryError(
          `Unknown page "${id}" in the menu's "${group}": the application's page identifiers are ${list}.`
        )
      }
      if (seen.has(id)) {
        throw new AppEntryError(`The page "${id}" is twice in the menu: keep one entry.`)
      }
      seen.add(id)
      return page
    })
  return { top: resolve('top', declared.top), bottom: resolve('bottom', declared.bottom ?? []) }
}
