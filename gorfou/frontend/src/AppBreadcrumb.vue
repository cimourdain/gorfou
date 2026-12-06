<script setup lang="ts">
/**
 * The breadcrumb, shown above every page: the pages that lead to the current one, from Home, each a
 * link but the last, which is the current page. Settings' General sub-page, for instance, shows
 * `Home / Settings / General`. Nothing is shown when the address is of no page.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAppEntries } from './appEntries'
import { breadcrumbOf } from './breadcrumb'
import { useListSession } from './list/presets'
import { useTasksStore } from './tasksStore'

const { pages } = useAppEntries()
const route = useRoute()
const router = useRouter()
const session = useListSession()
const tasks = useTasksStore()

/** The items of the current route's breadcrumb. */
const crumbs = computed(() =>
  breadcrumbOf(route.path, pages, (path) => {
    const title = router.resolve(path).meta.title
    if (typeof title === 'string') return title
    // A task's page is named after the task.
    const task = /^\/settings\/background-tasks\/([^/]+)$/.exec(path)?.[1]
    if (task) return tasks?.snapshot.value?.tasks.find((t) => t.key === task)?.label
    // A preset's page is named after the preset.
    const preset = /^\/list\/presets\/([^/]+)$/.exec(path)?.[1]
    return preset ? session?.presets.value.find((p) => p.id === preset)?.name : undefined
  })
)
console.debug('[template] Showing the breadcrumb')
</script>

<template>
  <nav v-if="crumbs.length" class="breadcrumb" aria-label="Breadcrumb">
    <ol>
      <li v-for="(crumb, index) in crumbs" :key="crumb.to">
        <span v-if="index === crumbs.length - 1" aria-current="page">{{ crumb.title }}</span>
        <RouterLink v-else :to="crumb.to">{{ crumb.title }}</RouterLink>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.breadcrumb {
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--color-border);
  font-size: 0.9rem;
}
.breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  list-style: none;
}
.breadcrumb li + li::before {
  content: '/';
  padding: 0 0.5rem;
}
.breadcrumb a {
  color: var(--color-accent);
  text-decoration: none;
}
.breadcrumb a:hover {
  text-decoration: underline;
}
.breadcrumb [aria-current='page'] {
  font-weight: 700;
}
</style>
