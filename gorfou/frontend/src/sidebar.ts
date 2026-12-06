/**
 * What the sidebar shows besides the pages: the groups of items it lists under a page, such as the
 * List's presets. A later Story (the List's presets, the settings' presets management) plugs its
 * items in with `useSidebar().setItems`, without the sidebar knowing what they are. A group belongs
 * to a page and is hidden with it.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `SidebarItem`, `SidebarGroup` and `Sidebar` types, `SIDEBAR`, `SIDEBAR_GROUPS`,
 * `createSidebar` and `useSidebar`.
 */
import { inject, ref, type InjectionKey, type Ref } from 'vue'

/** One entry of a group: a label and the address it leads to. */
export interface SidebarItem {
  /** Its identifier, unique in its group. */
  id: string
  /** What the sidebar shows. */
  label: string
  /** The address it leads to, such as `/list`. */
  to: string
}

/** A group of items listed under a page. */
export interface SidebarGroup {
  /** Its identifier, unique in the sidebar. */
  id: string
  /** The identifier of the page it is listed under. */
  pageId: string
  /** Its heading. */
  label: string
}

/** The template's groups, empty until the Story that fills each one. */
export const SIDEBAR_GROUPS: readonly SidebarGroup[] = Object.freeze([
  { id: 'presets', pageId: 'list', label: 'Presets' }
])

/** The sidebar's groups and their items. */
export interface Sidebar {
  /** The groups, in order. */
  groups: readonly SidebarGroup[]
  /** The items of each group, by group identifier. */
  items: Ref<Readonly<Record<string, readonly SidebarItem[]>>>
  /**
   * Sets the items of a group, replacing the previous ones.
   *
   * @param groupId - the group's identifier.
   * @param items - its items, in order.
   * @throws {Error} when the group is unknown.
   */
  setItems(groupId: string, items: readonly SidebarItem[]): void
}

/** The key the application provides its sidebar under. */
export const SIDEBAR: InjectionKey<Sidebar> = Symbol('sidebar')

/**
 * Creates the sidebar's state: every group empty.
 *
 * @param groups - the groups it holds.
 * @returns the sidebar.
 * @example
 * const sidebar = createSidebar()
 * sidebar.setItems('presets', [{ id: 'recent', label: 'Recent', to: '/list' }])
 */
export function createSidebar(groups: readonly SidebarGroup[] = SIDEBAR_GROUPS): Sidebar {
  const items = ref<Readonly<Record<string, readonly SidebarItem[]>>>(
    Object.fromEntries(groups.map((group) => [group.id, []]))
  )
  return {
    groups,
    items,
    setItems(groupId, next) {
      if (!groups.some((group) => group.id === groupId)) {
        throw new Error(`Unknown sidebar group "${groupId}".`)
      }
      console.debug(`[template] Setting ${next.length} item(s) of the sidebar group ${groupId}`)
      items.value = { ...items.value, [groupId]: [...next] }
    }
  }
}

/**
 * Reads, from a component's setup, the application's sidebar.
 *
 * @returns the sidebar.
 * @throws {Error} when called outside an application created by `createTemplateApp`.
 * @example
 * useSidebar().setItems('presets', [{ id: 'recent', label: 'Recent', to: '/list' }])
 */
export function useSidebar(): Sidebar {
  const sidebar = inject(SIDEBAR, null)
  if (!sidebar) {
    throw new Error('useSidebar() needs an application created by createTemplateApp().')
  }
  return sidebar
}
