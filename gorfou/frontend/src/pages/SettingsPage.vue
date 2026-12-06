<script setup lang="ts">
/**
 * The template's `settings` page, the Settings shell: a sub-navigation listing the settings sections
 * (General, Presets, Themes and so on, as the application shows them: see `useAppEntries`), and the
 * current section beside it, through the nested route of each one (see `router.ts`). An application
 * adds, hides or replaces a section in its customization, or replaces the `settings` entry's
 * component to give the page its own layout (see the "Pages and settings sections" page of Gorfou's
 * documentation).
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { useAppEntries } from '../appEntries'

const { settingsSections } = useAppEntries()
const route = useRoute()

/** The title of the section shown, the page's heading (a subpage names its section in `meta.heading`). */
const heading = computed(() => {
  const title = route.meta.heading ?? route.meta.title
  return typeof title === 'string' ? title : 'Settings'
})
console.debug(`[template] Showing the settings with ${settingsSections.length} section(s)`)
</script>

<template>
  <main class="settings-page">
    <h2 class="settings-title">Settings</h2>
    <div class="settings-body">
      <nav v-if="settingsSections.length > 0" class="settings-nav" aria-label="Settings sections">
        <ul>
          <li v-for="section in settingsSections" :key="section.id">
            <RouterLink
              :to="`/settings/${section.id}`"
              :data-section="section.id"
              active-class="settings-nav-active"
              :class="{ 'settings-nav-active': route.path.startsWith(`/settings/${section.id}/`) }"
              aria-current-value="page"
            >
              {{ section.title }}
            </RouterLink>
          </li>
        </ul>
      </nav>
      <section class="settings-section" :aria-label="heading">
        <h3 v-if="settingsSections.length > 0" class="settings-section-title">{{ heading }}</h3>
        <RouterView />
      </section>
    </div>
  </main>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
}
.settings-title,
.settings-section-title {
  margin: 0;
}
.settings-body {
  display: flex;
  min-width: 0;
  align-items: flex-start;
  gap: 24px;
}
.settings-nav {
  flex: none;
  width: 200px;
}
.settings-nav ul {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.settings-nav a {
  display: block;
  padding: 8px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  color: var(--color-text);
  text-decoration: none;
}
.settings-nav a:hover {
  border-color: var(--color-border);
  background: var(--color-hover);
}
.settings-nav a.settings-nav-active {
  border-color: var(--color-accent);
  background: var(--color-selected);
  color: var(--color-accent);
  font-weight: 700;
}
.settings-section {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
