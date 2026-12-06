<script setup lang="ts">
/**
 * The Settings → Themes section: a gallery with one tile per theme (the template's included themes,
 * the application's, then the custom ones), each previewed live on mock pages. Clicking a tile
 * applies the theme at once and it is remembered for the next start. "Create a theme" opens the
 * custom theme form, and a custom theme has a Delete button (the included ones don't).
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { ref } from 'vue'
import { useThemeStore } from '../themeStore'
import ThemeEditor from './ThemeEditor.vue'
import ThemePreview from './ThemePreview.vue'

const store = useThemeStore()
const creating = ref(false)
const error = ref('')

/**
 * Applies a theme and saves the choice.
 *
 * @param id - the theme's identifier.
 * @returns a promise settled once saved.
 * @example
 * await choose('nord-frost')
 */
async function choose(id: string): Promise<void> {
  error.value = ''
  try {
    await store.select(id)
  } catch (failure) {
    console.error('[template] The theme could not be saved:', failure)
    error.value = `The choice could not be saved: ${String(failure)}`
  }
}

/**
 * Deletes a custom theme.
 *
 * @param id - the theme's identifier.
 * @returns a promise settled once deleted.
 * @example
 * await remove('mine')
 */
async function remove(id: string): Promise<void> {
  error.value = ''
  try {
    await store.deleteCustom(id)
  } catch (failure) {
    console.error('[template] The theme could not be deleted:', failure)
    error.value = `The theme could not be deleted: ${String(failure)}`
  }
}
console.debug('[template] Showing the themes settings')
</script>

<template>
  <div class="settings-themes">
    <div class="themes-bar">
      <button v-if="!creating" type="button" class="themes-create" @click="creating = true">
        Create a theme
      </button>
    </div>
    <ThemeEditor v-if="creating" @created="creating = false" @cancel="creating = false" />
    <p v-if="error" class="themes-error" role="alert">{{ error }}</p>
    <ul class="themes-gallery" aria-label="Themes">
      <li
        v-for="theme in store.themes.value"
        :key="theme.id"
        class="themes-tile"
        :class="{ 'themes-tile--active': theme.id === store.selectedId.value }"
        :data-theme="theme.id"
      >
        <button
          type="button"
          class="themes-choose"
          :aria-pressed="theme.id === store.selectedId.value"
          :aria-label="`Use ${theme.name}`"
          @click="choose(theme.id)"
        >
          <ThemePreview :tokens="store.tokensOf(theme)" :scheme="theme.scheme" />
          <span class="themes-name">{{ theme.name }}</span>
        </button>
        <button
          v-if="store.custom.value.some((c) => c.id === theme.id)"
          type="button"
          class="themes-delete"
          :aria-label="`Delete ${theme.name}`"
          @click="remove(theme.id)"
        >
          Delete
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.settings-themes {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.themes-bar {
  display: flex;
}
.themes-create,
.themes-delete {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.themes-create:hover,
.themes-delete:hover {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.themes-error {
  margin: 0;
  color: var(--color-accent);
}
.themes-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.themes-tile {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}
.themes-tile--active {
  border-color: var(--color-accent);
  background: var(--color-selected);
}
.themes-choose {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.themes-name {
  font-weight: 700;
}
.themes-delete {
  align-self: flex-start;
}
</style>
