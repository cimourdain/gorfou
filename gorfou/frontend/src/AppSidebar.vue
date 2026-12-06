<script setup lang="ts">
/**
 * The sidebar, always visible: a link to each page of the resolved list, in order, the current one
 * marked, with the groups of items the sidebar holds under their page (the List's presets). An
 * added, hidden or replaced page needs no change here, and a group is hidden with its page. A group
 * without an item shows nothing yet.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useAppEntries } from './appEntries'
import { pagePath } from './router'
import { useSidebar } from './sidebar'

const { pages } = useAppEntries()
const sidebar = useSidebar()

/** The pages, each with the groups listed under it that have items. */
const entries = computed(() =>
  pages.map((page) => ({
    page,
    groups: sidebar.groups
      .filter((group) => group.pageId === page.id)
      .map((group) => ({ group, items: sidebar.items.value[group.id] ?? [] }))
      .filter(({ items }) => items.length > 0)
  }))
)
console.debug(`[template] Showing the sidebar with ${pages.length} page(s)`)
</script>

<template>
  <nav class="sidebar" aria-label="Main">
    <ul class="sidebar-pages">
      <li v-for="{ page, groups } in entries" :key="page.id">
        <RouterLink
          :to="pagePath(page.id)"
          :data-page="page.id"
          active-class=""
          exact-active-class="sidebar-active"
          aria-current-value="page"
        >
          {{ page.title }}
        </RouterLink>
        <section v-for="{ group, items } in groups" :key="group.id" :data-group="group.id">
          <h2>{{ group.label }}</h2>
          <ul>
            <li v-for="item in items" :key="item.id">
              <RouterLink :to="item.to">{{ item.label }}</RouterLink>
            </li>
          </ul>
        </section>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.sidebar {
  flex: none;
  width: 12rem;
  padding: 1rem;
  box-sizing: border-box;
  border-right: 1px solid var(--color-border);
}
.sidebar ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.sidebar a {
  display: block;
  padding: 0.4rem 0.6rem;
  text-decoration: none;
  color: inherit;
}
.sidebar a:hover,
.sidebar a.sidebar-active {
  color: var(--color-accent);
}
.sidebar a.sidebar-active {
  font-weight: 700;
}
.sidebar h2 {
  margin: 0.5rem 0.6rem 0.2rem;
  font-size: 0.8rem;
  text-transform: uppercase;
}
</style>
