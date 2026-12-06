<script setup lang="ts">
/**
 * The sidebar, always visible: a link with an icon to each page of the resolved list, in order, the
 * current one marked, with the groups of items the sidebar holds under their page (the List's
 * presets). The pages, their order and their grouping come from the application's menu (see
 * `resolveMenu` of `entries.ts`): by default every page in order, Settings and About fixed at the
 * bottom. A group is hidden with its page. A group without an item shows nothing yet.
 *
 * While a newer release is known, an "Update" tag follows "About" (a dot when the sidebar is collapsed).
 *
 * It is collapsed by default, showing only the icons. It expands while the mouse is over it, or
 * while it holds the keyboard's focus, and collapses when both leave. It pushes the page aside
 * rather than covering it.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAppEntries } from './appEntries'
import type { PageDefinition } from './entries'
import { DefaultIcon } from './icons'
import { pagePath } from './router'
import { useSidebar } from './sidebar'
import { useUpdateStore } from './updateStore'

const { menu } = useAppEntries()
const sidebar = useSidebar()
const updates = useUpdateStore()
const collapsed = ref(true)

/**
 * Expands or collapses the sidebar.
 *
 * @param expand - `true` to expand it, `false` to collapse it.
 * @returns nothing.
 * @example
 * setExpanded(true)
 */
function setExpanded(expand: boolean): void {
  if (collapsed.value === !expand) return
  collapsed.value = !expand
  console.debug(`[template] The sidebar is ${collapsed.value ? 'collapsed' : 'expanded'}`)
}

/**
 * Collapses the sidebar once the focus leaves it, not when it moves from one entry to another.
 *
 * @param event - the `focusout` event.
 * @returns nothing.
 * @example
 * onFocusOut(event)
 */
function onFocusOut(event: FocusEvent): void {
  const nav = event.currentTarget as HTMLElement
  if (!nav.contains(event.relatedTarget as Node | null)) setExpanded(false)
}

/**
 * Lists the pages of a menu group, each with the groups of items listed under it that have items.
 *
 * @param group - the pages of the menu group.
 * @returns the entries to show.
 * @example
 * entriesOf(menu.top)
 */
function entriesOf(group: readonly PageDefinition[]) {
  return group.map((page) => ({
    page,
    groups: sidebar.groups
      .filter((item) => item.pageId === page.id)
      .map((item) => ({ group: item, items: sidebar.items.value[item.id] ?? [] }))
      .filter(({ items }) => items.length > 0)
  }))
}
const top = computed(() => entriesOf(menu.top))
const bottom = computed(() => entriesOf(menu.bottom))
console.debug(`[template] Showing the sidebar with ${menu.top.length + menu.bottom.length} page(s)`)
</script>

<template>
  <nav
    class="sidebar"
    :class="{ collapsed }"
    aria-label="Main"
    @mouseenter="setExpanded(true)"
    @mouseleave="setExpanded(false)"
    @focusin="setExpanded(true)"
    @focusout="onFocusOut"
  >
    <template v-for="(section, index) in [top, bottom]" :key="index">
      <ul class="sidebar-pages" :class="{ 'sidebar-bottom': index === 1 }">
        <li v-for="{ page, groups } in section" :key="page.id">
          <RouterLink
            :to="pagePath(page.id)"
            :data-page="page.id"
            :title="page.title"
            active-class="sidebar-active"
            exact-active-class=""
            aria-current-value="page"
          >
            <component :is="page.icon ?? DefaultIcon" />
            <span class="sidebar-label">{{ page.title }}</span>
            <span
              v-if="page.id === 'about' && updates?.latest.value"
              class="sidebar-update"
              data-test="update-tag"
              :title="`Version ${updates.latest.value.version} is available`"
            >
              <span class="sidebar-update-text">Update</span>
            </span>
          </RouterLink>
          <section
            v-for="{ group, items } in groups"
            v-show="!collapsed"
            :key="group.id"
            :data-group="group.id"
          >
            <h2>{{ group.label }}</h2>
            <ul>
              <li v-for="item in items" :key="item.id">
                <RouterLink :to="item.to">{{ item.label }}</RouterLink>
              </li>
            </ul>
          </section>
        </li>
      </ul>
    </template>
  </nav>
</template>

<style scoped>
.sidebar {
  flex: none;
  display: flex;
  flex-direction: column;
  width: 12rem;
  padding: 0.5rem;
  box-sizing: border-box;
  border-right: 1px solid var(--color-border);
  background: var(--color-surface);
  transition: width 0.15s;
}
.sidebar.collapsed {
  width: 3.5rem;
}
.sidebar ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.sidebar .sidebar-bottom {
  margin-top: auto;
}
.sidebar a {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem 0.75rem;
  box-sizing: border-box;
  border: 0;
  border-radius: 6px;
  background: none;
  font: inherit;
  text-align: left;
  text-decoration: none;
  color: inherit;
  cursor: pointer;
}
.sidebar a:hover {
  background: var(--color-hover);
}
.sidebar a:hover,
.sidebar a.sidebar-active {
  color: var(--color-accent);
}
.sidebar a.sidebar-active {
  background: var(--color-selected);
}
.sidebar a.sidebar-active {
  font-weight: 700;
}
.sidebar :deep(.icon) {
  flex: none;
}
.sidebar-label {
  white-space: nowrap;
}
.collapsed .sidebar-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.sidebar h2 {
  margin: 0.5rem 0.75rem 0.2rem;
  font-size: 0.8rem;
  text-transform: uppercase;
}
.sidebar-update {
  margin-left: auto;
  padding: 0 6px;
  border-radius: 8px;
  background: var(--color-accent);
  color: var(--color-background);
  font-size: 11px;
  font-weight: 700;
}
.collapsed .sidebar-update {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 8px;
  height: 8px;
  padding: 0;
}
.collapsed .sidebar-update-text {
  display: none;
}
</style>
