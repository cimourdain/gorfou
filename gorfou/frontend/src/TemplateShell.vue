<script setup lang="ts">
/**
 * The application's root component: shows the page of the current route. The routes are made from
 * the resolved page list (see `router.ts`), so nothing is shown when every page is hidden.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
console.debug('[template] Showing the current route')
</script>

<template>
  <RouterView />
</template>
