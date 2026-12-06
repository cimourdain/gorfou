<script setup lang="ts">
/**
 * The Settings → Presets section: lists every saved List preset in the order the sidebar shows them,
 * each with a "Show in sidebar" toggle, ↑ and ↓ buttons to reorder, and an optional name the
 * sidebar shows in place of the preset's own (which is unchanged). Every change is saved at once
 * and the sidebar follows. Without any preset, it says so and links to the List page.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useListSession } from '../list/presets'

const session = useListSession()
const presets = computed(() => session?.presets.value ?? [])
const error = ref('')

/**
 * Runs a change of the session, and shows its failure.
 *
 * @param change - what to save.
 * @returns a promise settled once saved.
 * @example
 * await run(() => session.move('a', 1))
 */
async function run(change: () => Promise<void>): Promise<void> {
  error.value = ''
  try {
    await change()
  } catch (failure) {
    console.error('[template] A preset could not be saved:', failure)
    error.value = `The change could not be saved: ${String(failure)}`
  }
}

/**
 * Saves the sidebar name typed for a preset, when it changed.
 *
 * @param id - the preset's identifier.
 * @param event - the `change` event of the name's input.
 * @returns a promise settled once saved.
 * @example
 * await rename('ada-by-size', event)
 */
async function rename(id: string, event: Event): Promise<void> {
  const value = (event.target as HTMLInputElement).value
  console.debug('[template] The user renamed a preset for the sidebar')
  await run(() => session!.configure(id, { sidebarName: value }))
}
console.debug('[template] Showing the presets settings')
</script>

<template>
  <div class="settings-presets">
    <p v-if="!session || (session.loaded.value && presets.length === 0)" class="presets-empty">
      No preset saved yet. Save one from the <RouterLink to="/list">List</RouterLink> page.
    </p>
    <p v-if="error" class="presets-error" role="alert">{{ error }}</p>
    <ol v-if="presets.length > 0" class="presets-list" aria-label="Presets">
      <li v-for="(preset, index) in presets" :key="preset.id" class="presets-row">
        <span class="presets-name">{{ preset.name }}</span>
        <label class="presets-show">
          <input
            type="checkbox"
            :checked="preset.showInSidebar"
            :aria-label="`Show ${preset.name} in sidebar`"
            @change="
              run(() =>
                session!.configure(preset.id, {
                  showInSidebar: ($event.target as HTMLInputElement).checked
                })
              )
            "
          />
          Show in sidebar
        </label>
        <input
          type="text"
          class="presets-sidebar-name"
          :value="preset.sidebarName ?? ''"
          :placeholder="preset.name"
          :aria-label="`Sidebar name of ${preset.name}`"
          @change="rename(preset.id, $event)"
        />
        <span class="presets-move">
          <button
            type="button"
            :disabled="index === 0"
            :aria-label="`Move ${preset.name} up`"
            @click="run(() => session!.move(preset.id, -1))"
          >
            ↑
          </button>
          <button
            type="button"
            :disabled="index === presets.length - 1"
            :aria-label="`Move ${preset.name} down`"
            @click="run(() => session!.move(preset.id, 1))"
          >
            ↓
          </button>
        </span>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.settings-presets {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.presets-empty,
.presets-error {
  margin: 0;
}
.presets-error {
  color: var(--color-accent);
}
.presets-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.presets-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}
.presets-name {
  flex: 1 1 120px;
  min-width: 0;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.presets-show {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}
.presets-sidebar-name {
  flex: 1 1 140px;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
}
.presets-move {
  display: flex;
  gap: 4px;
}
.presets-move button {
  width: 30px;
  height: 30px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.presets-move button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
</style>
