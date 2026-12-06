<script setup lang="ts">
/**
 * The application's root component, the layout every page is shown in: the sidebar, always
 * visible, beside the breadcrumb and the page of the current route, over the theme's tokens (`theme.css`). The routes are made from the resolved page list (see `router.ts`), so nothing but the
 * sidebar is shown when every page is hidden.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { onMounted } from 'vue'
import AppBreadcrumb from './AppBreadcrumb.vue'
import AppSidebar from './AppSidebar.vue'
import UnlockPrompt from './pages/UnlockPrompt.vue'
import { useSecurityStore } from './securityStore'
import './theme.css'

const security = useSecurityStore()
// Nothing renders until the backend said whether a password is set, nor while it is not entered.
onMounted(() => void security?.refresh())

console.debug('[template] Showing the shell')
</script>

<template>
  <div v-if="security && !security.unlocked.value && security.enabled.value === null" />
  <UnlockPrompt v-else-if="security && !security.unlocked.value" />
  <div v-else class="shell">
    <AppSidebar />
    <div class="shell-content">
      <AppBreadcrumb />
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
  padding: 0 1.5rem;
  box-sizing: border-box;
}
</style>
