<script setup lang="ts">
/**
 * The page of one saved preset (`/list/presets/:id`): the List page, opened with the preset's own
 * search, filters, sort, layout and shown attributes. Once the presets are loaded, an unknown
 * preset (deleted, or never saved) leads back to the List page.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useListSession } from '../list/presets'
import ListPage from './ListPage.vue'

const route = useRoute()
const router = useRouter()
const session = useListSession()
const id = computed(() => String(route.params.id ?? ''))
const preset = computed(() => session?.presets.value.find((p) => p.id === id.value))

watch(
  () => [session?.loaded.value, preset.value] as const,
  ([loaded, found]) => {
    if (loaded && !found) {
      console.warn('[template] The preset does not exist: back to the list')
      void router.replace('/list')
    }
  },
  { immediate: true }
)
</script>

<template>
  <ListPage v-if="preset" :key="preset.id" :preset-id="preset.id" />
  <main v-else />
</template>
