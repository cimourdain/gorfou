<script setup lang="ts">
/**
 * The Settings → Import/Export section. **Export**: choose the parts (the List presets, the custom
 * themes, the settings, the application's data), then "Export settings…" asks where to save and
 * writes a JSON file named `<package-name>-settings-<date>-<time>.json`. **Import**: "Choose a
 * file…" reads and validates a file and shows what it holds; nothing changes until "Import and
 * replace" is clicked, which replaces the chosen parts the file holds. A file that is invalid, of an
 * unknown format version or not an export of this application is refused whole with the reason.
 * After an import the presets and the themes are reloaded, so the other pages follow at once.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, inject, reactive, ref } from 'vue'
import { open, save } from '@tauri-apps/plugin-dialog'
import { fileReadText, fileWriteText } from '../commands'
import {
  applyImport,
  exportFileName,
  gatherExport,
  parseExport,
  type ExportFile,
  type ExportParts
} from '../exchange'
import { useListSession } from '../list/presets'
import { THEME_STORE } from '../themeStore'

const session = useListSession()
const themeStore = inject(THEME_STORE, null)

/** The labels of the parts, in the order they are listed. */
const PARTS: { key: keyof ExportParts; label: string }[] = [
  { key: 'presets', label: 'Include presets' },
  { key: 'customThemes', label: 'Include custom themes' },
  { key: 'settings', label: 'Include settings' },
  { key: 'data', label: 'Include data' }
]

const exportParts = reactive<ExportParts>({
  presets: true,
  customThemes: true,
  settings: true,
  data: true
})
const importParts = reactive<ExportParts>({
  presets: true,
  customThemes: true,
  settings: true,
  data: true
})
const exportNote = ref('')
const exportError = ref('')
const loaded = ref<ExportFile | null>(null)
const loadedName = ref('')
const importError = ref('')
const importNote = ref('')
const busy = ref(false)

/** What the loaded file holds, as the preview says it. */
const contents = computed(() => {
  const file = loaded.value
  if (!file) return []
  const lines: { key: keyof ExportParts; text: string }[] = []
  if (file.presets) lines.push({ key: 'presets', text: `${file.presets.items.length} preset(s)` })
  if (file.customThemes) {
    lines.push({ key: 'customThemes', text: `${file.customThemes.items.length} custom theme(s)` })
  }
  if (file.settings) lines.push({ key: 'settings', text: 'the settings' })
  if (file.data) lines.push({ key: 'data', text: `${file.data.elements.length} element(s)` })
  return lines
})
const canImport = computed(
  () => !busy.value && contents.value.some((line) => importParts[line.key])
)

/**
 * Asks where to save, then writes the export of the chosen parts.
 *
 * @returns a promise settled once the file is written or the user cancelled.
 * @example
 * await exportSettings()
 */
async function exportSettings(): Promise<void> {
  exportNote.value = ''
  exportError.value = ''
  const now = new Date()
  try {
    const path = await save({
      defaultPath: exportFileName(now),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (!path) {
      console.debug('[template] The user cancelled the export')
      return
    }
    const file = await gatherExport(exportParts, now)
    await fileWriteText(path, `${JSON.stringify(file, null, 2)}\n`)
    console.info('[template] The user exported the settings')
    exportNote.value = 'The settings were exported.'
  } catch (error) {
    console.error('[template] The export failed:', error)
    exportError.value = `The export failed: ${String(error)}`
  }
}

/**
 * Asks for a file, reads it and shows what it holds, or why it is refused.
 *
 * @returns a promise settled once the file is read or the user cancelled.
 * @example
 * await chooseFile()
 */
async function chooseFile(): Promise<void> {
  importNote.value = ''
  importError.value = ''
  loaded.value = null
  try {
    const path = await open({ multiple: false, filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (typeof path !== 'string') {
      console.debug('[template] The user cancelled the import')
      return
    }
    const parsed = parseExport(await fileReadText(path))
    if (!parsed.ok) {
      console.warn('[template] An import file was refused')
      importError.value = parsed.reason
      return
    }
    loaded.value = parsed.file
    loadedName.value = path.split(/[\\/]/).pop() ?? path
    console.info('[template] An import file was read')
  } catch (error) {
    console.error('[template] The file could not be read:', error)
    importError.value = `The file could not be read: ${String(error)}`
  }
}

/**
 * Replaces the chosen parts with the file's, then reloads the presets and the themes.
 *
 * @returns a promise settled once imported, or once the failure is shown.
 * @example
 * await importAndReplace()
 */
async function importAndReplace(): Promise<void> {
  if (!loaded.value) return
  busy.value = true
  importNote.value = ''
  importError.value = ''
  try {
    const done = await applyImport(loaded.value, importParts)
    await Promise.all([session?.load(), themeStore?.load()])
    console.info('[template] The user imported a file')
    const names = PARTS.filter((p) => done[p.key]).map((p) => p.label.replace('Include ', ''))
    importNote.value = `Imported: ${names.join(', ')}.`
    loaded.value = null
  } catch (error) {
    console.error('[template] The import failed:', error)
    importError.value = `The import failed, nothing was changed: ${String(error)}`
  } finally {
    busy.value = false
  }
}
console.debug('[template] Showing the import and export settings')
</script>

<template>
  <div class="settings-exchange">
    <section class="exchange-block" aria-label="Export">
      <h4>Export</h4>
      <label v-for="part in PARTS" :key="part.key" class="exchange-option">
        <input v-model="exportParts[part.key]" type="checkbox" />
        {{ part.label }}
      </label>
      <p class="exchange-hint">
        The included themes are never exported: they come with the application.
      </p>
      <button type="button" class="exchange-button" @click="exportSettings">
        Export settings…
      </button>
      <p v-if="exportNote" class="exchange-note" role="status">{{ exportNote }}</p>
      <p v-if="exportError" class="exchange-error" role="alert">{{ exportError }}</p>
    </section>

    <section class="exchange-block" aria-label="Import">
      <h4>Import</h4>
      <button type="button" class="exchange-button" @click="chooseFile">Choose a file…</button>
      <p v-if="importError" class="exchange-error" role="alert">{{ importError }}</p>
      <div v-if="loaded" class="exchange-preview">
        <p>
          <strong>{{ loadedName }}</strong> holds:
        </p>
        <label v-for="line in contents" :key="line.key" class="exchange-option">
          <input
            v-model="importParts[line.key]"
            type="checkbox"
            :aria-label="`Import ${line.key}`"
          />
          {{ line.text }}
        </label>
        <p class="exchange-hint">Importing replaces the current content of the checked parts.</p>
        <button
          type="button"
          class="exchange-button"
          :disabled="!canImport"
          @click="importAndReplace"
        >
          Import and replace
        </button>
      </div>
      <p v-if="importNote" class="exchange-note" role="status">{{ importNote }}</p>
    </section>
  </div>
</template>

<style scoped>
.settings-exchange {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.exchange-block {
  display: flex;
  flex: 1 1 280px;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.exchange-block h4 {
  margin: 0;
}
.exchange-option {
  display: flex;
  align-items: center;
  gap: 8px;
}
.exchange-hint {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 13px;
}
.exchange-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.exchange-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.exchange-button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
.exchange-note {
  margin: 0;
}
.exchange-error {
  margin: 0;
  color: var(--color-accent);
}
.exchange-preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.exchange-preview p {
  margin: 0;
}
</style>
