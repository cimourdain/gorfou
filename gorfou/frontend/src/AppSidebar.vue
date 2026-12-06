<script setup lang="ts">
/**
 * The sidebar, always visible: a link with an icon to each page of the resolved list, in order, the
 * current one marked, with the groups of items the sidebar holds under their page (the List's
 * presets). Settings and About are fixed at the bottom. An added, hidden or replaced page needs no
 * change here, and a group is hidden with its page. A group without an item shows nothing yet.
 *
 * It is collapsed by default, showing only the icons; its first item, the menu button, expands and
 * collapses it. The collapsed state is not kept between starts.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useAppEntries } from './appEntries'
import { DefaultIcon, MenuIcon } from './icons'
import { pagePath } from './router'
import { useSidebar } from './sidebar'

/** The pages fixed at the bottom of the sidebar, in order. */
const BOTTOM_PAGES = ['settings', 'about']

const { pages } = useAppEntries()
const sidebar = useSidebar()
const collapsed = ref(true)

/**
 * Expands the sidebar when it is collapsed, and collapses it when it is expanded.
 *
 * @returns nothing.
 * @example
 * toggle()
 */
function toggle(): void {
  collapsed.value = !collapsed.value
  console.debug(`[template] The sidebar is ${collapsed.value ? 'collapsed' : 'expanded'}`)
}

/** The pages, each with the groups listed under it that have items. */
const entries = computed(() =>
  pages.map((page) => ({
    page,
    bottom: BOTTOM_PAGES.includes(page.id),
    groups: sidebar.groups
      .filter((group) => group.pageId === page.id)
      .map((group) => ({ group, items: sidebar.items.value[group.id] ?? [] }))
      .filter(({ items }) => items.length > 0)
  }))
)
const top = computed(() => entries.value.filter((entry) => !entry.bottom))
const bottom = computed(() => entries.value.filter((entry) => entry.bottom))
console.debug(`[template] Showing the sidebar with ${pages.length} page(s)`)
</script>

<template>
  <nav class="sidebar" :class="{ collapsed }" aria-label="Main">
    <button
      type="button"
      class="sidebar-toggle"
      :aria-expanded="!collapsed"
      :title="collapsed ? 'Expand the menu' : 'Collapse the menu'"
      :aria-label="collapsed ? 'Expand the menu' : 'Collapse the menu'"
      @click="toggle"
    >
      <component :is="MenuIcon" />
    </button>
    <template v-for="(section, index) in [top, bottom]" :key="index">
      <ul class="sidebar-pages" :class="{ 'sidebar-bottom': index === 1 }">
        <li v-for="{ page, groups } in section" :key="page.id">
          <RouterLink
            :to="pagePath(page.id)"
            :data-page="page.id"
            :title="page.title"
            active-class=""
            exact-active-class="sidebar-active"
            aria-current-value="page"
          >
            <component :is="page.icon ?? DefaultIcon" />
            <span class="sidebar-label">{{ page.title }}</span>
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
.sidebar a,
.sidebar-toggle {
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
.sidebar a:hover,
.sidebar-toggle:hover,
.sidebar a.sidebar-active {
  color: var(--color-accent);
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
</style>
