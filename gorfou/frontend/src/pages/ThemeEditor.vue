<script setup lang="ts">
/**
 * The custom theme form of Settings → Themes. It starts from the theme in use: a name, a color
 * scheme (which sets how the browser's own controls look) and the value of every token, the
 * application's included, with the live preview following each change. Basic mode has a text field
 * and a color picker per token; Advanced mode has the raw custom properties as a text area, with a
 * collapsible reference of the tokens, and reports an invalid declaration under it without losing
 * the rest. Switching between the modes keeps what was set. Creating saves and applies the theme.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, reactive, ref } from 'vue'
import { THEME_TOKENS, type ThemeScheme } from '../theme'
import { parseDeclarations, serializeDeclarations, TOKEN_DESCRIPTIONS } from '../themeEditing'
import { isTokenValue, useThemeStore } from '../themeStore'
import ThemePreview from './ThemePreview.vue'

const emit = defineEmits<{ created: [id: string]; cancel: [] }>()
const store = useThemeStore()

const name = ref('')
const scheme = ref<ThemeScheme>(store.active.value.scheme)
const mode = ref<'basic' | 'advanced'>('basic')
const draft = reactive<Record<string, string>>({ ...store.tokensOf(store.active.value) })
const text = ref('')
const textErrors = ref<string[]>([])
const failure = ref('')

/** The tokens of the form: the template's, then the application's. */
const tokens = computed(() => [
  ...THEME_TOKENS.map((token) => ({ name: token as string, label: TOKEN_DESCRIPTIONS[token] })),
  ...(store.extension.tokens ?? []).map((t) => ({ name: t.name, label: t.label }))
])
const known = computed(() => tokens.value.map((t) => t.name))

/** The values of Basic mode that are not acceptable. */
const basicErrors = computed(() =>
  tokens.value
    .filter((t) => !isTokenValue(t.name, draft[t.name] ?? ''))
    .map((t) => `${t.name} has no valid value.`)
)
const errors = computed(() => (mode.value === 'basic' ? basicErrors.value : textErrors.value))
const canCreate = computed(() => name.value.trim() !== '' && errors.value.length === 0)

/**
 * Reads the text area into the draft: the valid declarations are kept, the others reported.
 *
 * @example
 * readText() // after the user typed in the text area
 */
function readText(): void {
  const { values, errors: found } = parseDeclarations(text.value, known.value)
  Object.assign(draft, values)
  textErrors.value = found
}

/**
 * Switches between Basic and Advanced, converting what was set.
 *
 * @param next - the mode to show.
 * @example
 * setMode('advanced')
 */
function setMode(next: 'basic' | 'advanced'): void {
  if (next === mode.value) return
  console.debug(`[template] The theme editor switches to ${next} mode`)
  if (next === 'advanced') {
    text.value = serializeDeclarations(Object.fromEntries(known.value.map((n) => [n, draft[n]])))
    textErrors.value = []
  } else {
    readText()
  }
  mode.value = next
}

/**
 * Whether a value can be shown by a color picker, which takes `#rrggbb` only.
 *
 * @param value - the token's value.
 * @returns `true` for a six digits hexadecimal color.
 * @example
 * isHex(draft['--color-accent']) // true for a six digits hexadecimal color
 */
function isHex(value: string | undefined): boolean {
  return /^#[0-9a-f]{6}$/i.test(value ?? '')
}

/**
 * Creates the theme from the draft, uses it and tells the page.
 *
 * @returns a promise settled once saved.
 * @example
 * await create()
 */
async function create(): Promise<void> {
  if (mode.value === 'advanced') readText()
  if (!canCreate.value) return
  failure.value = ''
  try {
    const theme = await store.createCustom(name.value, scheme.value, { ...draft })
    emit('created', theme.id)
  } catch (error) {
    console.error('[template] The theme could not be created:', error)
    failure.value = `The theme could not be saved: ${String(error)}`
  }
}
console.debug('[template] Showing the theme editor')
</script>

<template>
  <form class="theme-editor" aria-label="Create a theme" @submit.prevent="create">
    <div class="editor-head">
      <label>
        Name
        <input v-model="name" type="text" class="editor-name" aria-label="Theme name" />
      </label>
      <fieldset class="editor-scheme">
        <legend>Color scheme</legend>
        <label><input v-model="scheme" type="radio" value="light" /> Light</label>
        <label><input v-model="scheme" type="radio" value="dark" /> Dark</label>
      </fieldset>
      <div class="editor-modes" role="group" aria-label="Mode">
        <button
          type="button"
          :class="{ 'editor-mode--on': mode === 'basic' }"
          :aria-pressed="mode === 'basic'"
          @click="setMode('basic')"
        >
          Basic
        </button>
        <button
          type="button"
          :class="{ 'editor-mode--on': mode === 'advanced' }"
          :aria-pressed="mode === 'advanced'"
          @click="setMode('advanced')"
        >
          Advanced
        </button>
      </div>
    </div>

    <div class="editor-body">
      <div v-if="mode === 'basic'" class="editor-tokens">
        <div v-for="token in tokens" :key="token.name" class="editor-token">
          <input
            v-if="isHex(draft[token.name])"
            v-model="draft[token.name]"
            type="color"
            :aria-label="`${token.name} picker`"
          />
          <span v-else class="editor-swatch" :style="{ background: draft[token.name] }"></span>
          <input
            v-model="draft[token.name]"
            type="text"
            class="editor-value"
            :aria-label="token.name"
            spellcheck="false"
          />
          <span class="editor-label">{{ token.label }}</span>
        </div>
      </div>
      <div v-else class="editor-advanced">
        <textarea
          v-model="text"
          class="editor-text"
          rows="12"
          spellcheck="false"
          aria-label="Custom properties"
          @input="readText"
        ></textarea>
        <ul v-if="textErrors.length > 0" class="editor-errors" role="alert">
          <li v-for="error in textErrors" :key="error">{{ error }}</li>
        </ul>
        <details class="editor-reference">
          <summary>Available variables</summary>
          <ul>
            <li v-for="token in tokens" :key="token.name">
              <code>{{ token.name }}</code> — {{ token.label }}
            </li>
          </ul>
        </details>
      </div>
      <ThemePreview class="editor-preview" :tokens="draft" :scheme="scheme" />
    </div>

    <ul v-if="mode === 'basic' && basicErrors.length > 0" class="editor-errors" role="alert">
      <li v-for="error in basicErrors" :key="error">{{ error }}</li>
    </ul>
    <p v-if="failure" class="editor-errors" role="alert">{{ failure }}</p>
    <div class="editor-actions">
      <button type="submit" :disabled="!canCreate">Create the theme</button>
      <button type="button" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>

<style scoped>
.theme-editor {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.editor-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 16px;
}
.editor-scheme {
  display: flex;
  gap: 12px;
  margin: 0;
  padding: 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
}
.editor-name,
.editor-value,
.editor-text {
  padding: 6px 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
}
.editor-modes {
  display: flex;
  margin-left: auto;
}
.editor-modes button,
.editor-actions button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.editor-modes button:first-child {
  border-radius: 6px 0 0 6px;
}
.editor-modes button:last-child {
  border-radius: 0 6px 6px 0;
}
.editor-actions button {
  border-radius: 6px;
}
.editor-modes .editor-mode--on {
  border-color: var(--color-accent);
  background: var(--color-selected);
  color: var(--color-accent);
}
.editor-actions button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
.editor-body {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.editor-tokens,
.editor-advanced {
  display: flex;
  flex: 1 1 320px;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.editor-preview {
  flex: 1 1 280px;
  align-self: flex-start;
}
.editor-token {
  display: flex;
  align-items: center;
  gap: 8px;
}
.editor-swatch {
  width: 28px;
  height: 28px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
}
.editor-value {
  width: 120px;
}
.editor-label {
  color: var(--color-text-muted);
  font-size: 12px;
}
.editor-text {
  font-family: monospace;
}
.editor-errors {
  margin: 0;
  padding-left: 18px;
  color: var(--color-accent);
}
.editor-actions {
  display: flex;
  gap: 8px;
}
</style>
