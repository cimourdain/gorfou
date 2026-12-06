<script setup lang="ts">
/**
 * The application's root component: the sidebar, always visible, beside the page of the current
 * route. The routes are made from the resolved page list (see `router.ts`), so nothing but the
 * sidebar is shown when every page is hidden.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import AppSidebar from './AppSidebar.vue'

console.debug('[template] Showing the shell')
</script>

<template>
  <div class="shell">
    <AppSidebar />
    <div class="shell-content">
      <RouterView />
    </div>
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  min-height: 100vh;
}
.shell-content {
  flex: 1;
  min-width: 0;
}
</style>
