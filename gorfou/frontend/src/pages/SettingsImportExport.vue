<script setup lang="ts">
/**
 * The Settings → Import/Export section. **Export**: choose the parts (the List presets, the custom
 * themes, the settings, the application's data), then "Export settings…" asks where to save and
 * writes a JSON file named `<package-name>-settings-<date>-<time>.json`. **Import**: "Choose a
 * file…" reads and validates a file and shows what it holds; nothing changes until "Import and
 * replace" is clicked, which replaces the chosen parts the file holds. A file that is invalid, of an
 * unknown format version or not an export of this application is refused whole with the reason.
 * After an import the presets and the themes are reloaded, so the other pages follow at once.
 * **Protect with a password** (off by default) encrypts the exported file with a password chosen for
 * it, confirmed and kept nowhere (not the application's); such a file asks for its password before
 * showing what it holds, and a wrong one allows another try. Exporting in clear while the
 * application's data is encrypted warns that the file will be readable.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, inject, reactive, ref } from 'vue'
import { open, save } from '@tauri-apps/plugin-dialog'
import { fileReadText, fileWriteText, textIsSealed, textOpen, textSeal } from '../commands'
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
import { useSecurityStore } from '../securityStore'

const session = useListSession()
const themeStore = inject(THEME_STORE, null)
const security = useSecurityStore()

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
const protect = ref(false)
const exportPassword = ref('')
const exportConfirmation = ref('')
const pendingText = ref('')
const pendingName = ref('')
const importPassword = ref('')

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
  if (protect.value && !exportPassword.value) {
    exportError.value = 'Enter the password that protects the file.'
    return
  }
  if (protect.value && exportPassword.value !== exportConfirmation.value) {
    exportError.value = 'The two passwords differ: nothing was exported.'
    return
  }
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
    const text = `${JSON.stringify(file, null, 2)}\n`
    await fileWriteText(path, protect.value ? await textSeal(text, exportPassword.value) : text)
    console.info('[template] The user exported the settings')
    exportNote.value = protect.value
      ? 'The settings were exported, protected by the password.'
      : 'The settings were exported.'
    exportPassword.value = ''
    exportConfirmation.value = ''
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
  pendingText.value = ''
  try {
    const path = await open({ multiple: false, filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (typeof path !== 'string') {
      console.debug('[template] The user cancelled the import')
      return
    }
    const text = await fileReadText(path)
    const name = path.split(/[\\/]/).pop() ?? path
    if (await textIsSealed(text)) {
      console.info('[template] An import file asks for its password')
      pendingText.value = text
      pendingName.value = name
      importPassword.value = ''
      return
    }
    showFile(text, name)
  } catch (error) {
    console.error('[template] The file could not be read:', error)
    importError.value = `The file could not be read: ${String(error)}`
  }
}

/**
 * Parses the text of an import file and shows what it holds, or why it is refused.
 *
 * @param text - the file's JSON text.
 * @param name - the file's name, shown with its content.
 * @example
 * showFile('{"formatVersion":2}', 'export.json')
 */
function showFile(text: string, name: string): void {
  const parsed = parseExport(text)
  if (!parsed.ok) {
    console.warn('[template] An import file was refused')
    importError.value = parsed.reason
    return
  }
  loaded.value = parsed.file
  loadedName.value = name
  console.info('[template] An import file was read')
}

/**
 * Opens the protected file with the password typed for it; a wrong one allows another try, a
 * damaged or altered file is refused whole.
 *
 * @returns a promise settled once the content is shown or the reason is.
 * @example
 * await openProtected()
 */
async function openProtected(): Promise<void> {
  importError.value = ''
  try {
    const text = await textOpen(pendingText.value, importPassword.value)
    const name = pendingName.value
    pendingText.value = ''
    importPassword.value = ''
    showFile(text, name)
  } catch (error) {
    console.warn('[template] The protected file was not opened')
    importPassword.value = ''
    const reason = String(error)
    importError.value = reason.includes('wrong password')
      ? 'Wrong password: try again.'
      : `The file was refused: ${reason}`
    // Only a wrong password allows another try; a damaged file is refused whole.
    if (!reason.includes('wrong password')) pendingText.value = ''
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
      <label class="exchange-option">
        <input v-model="protect" type="checkbox" />
        Protect with a password
      </label>
      <template v-if="protect">
        <label class="exchange-field"
          >Password for this file<input v-model="exportPassword" type="password" autocomplete="new-password"
        /></label>
        <label class="exchange-field"
          >Confirm the password<input v-model="exportConfirmation" type="password" autocomplete="new-password"
        /></label>
        <p class="exchange-hint">
          The password is kept nowhere and can't be recovered: without it the file can't be opened.
          The file and the password are enough to open it on another computer.
        </p>
      </template>
      <p v-else-if="security?.enabled.value" class="exchange-hint" data-test="clear-warning">
        Your data is encrypted in the application, but this file will be readable by anyone who gets
        it.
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
      <form v-if="pendingText" class="exchange-preview" @submit.prevent="openProtected">
        <p>
          <strong>{{ pendingName }}</strong> is protected by a password.
        </p>
        <label class="exchange-field"
          >Password<input v-model="importPassword" type="password" autocomplete="off"
        /></label>
        <button type="submit" class="exchange-button" :disabled="!importPassword">Open the file</button>
      </form>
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
.exchange-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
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
