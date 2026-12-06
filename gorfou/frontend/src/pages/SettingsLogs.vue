<script setup lang="ts">
/**
 * The Settings → Logs section: the backend's stored logs, searched with a **regular expression**
 * (case-insensitive, on the message; an invalid expression shows nothing and is flagged, as the
 * List page's search) over a **date and time range** that defaults to the last 10 minutes up to now
 * (computed when the page opens, and both bounds are editable), and narrowed by a **minimum level**
 * (Error, Warning, Info, Debug or Trace; the default shows every level), applied on the entries found
 * without asking the backend again. The newest entries come first and a
 * search without result says so. "Clear logs…" opens a dialog: delete all logs, or the ones older
 * than a date and time, then a confirmation, since it can't be undone.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { clearLogs, searchLogs, type LogEntry } from '../commands'
import { formatTime } from '../tasksFormat'

/** Ten minutes, in milliseconds. */
const WINDOW = 10 * 60_000

/**
 * Formats a date for a `datetime-local` input, in the user's time zone.
 *
 * @param millis - milliseconds since the Unix epoch.
 * @returns for instance "2026-12-06T10:30".
 * @example
 * toInput(Date.now())
 */
function toInput(millis: number): string {
  return new Date(millis - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const pattern = ref('')
const from = ref('')
const to = ref('')
/** What the last search found, before the level filter. */
const found = ref<LogEntry[]>([])
/** The levels, from the most severe to the least. */
const LEVELS = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE']
/** The least severe level shown: the default shows every level. */
const minLevel = ref('TRACE')
/** The found entries at the minimum level or more severe. */
const entries = computed(() =>
  found.value.filter((entry) => {
    const rank = LEVELS.indexOf(entry.level.toUpperCase())
    return rank === -1 || rank <= LEVELS.indexOf(minLevel.value)
  })
)
const searched = ref(false)
const invalid = ref('')
const error = ref('')
const clearing = ref(false)
const clearMode = ref<'all' | 'before'>('all')
const before = ref('')
const confirming = ref(false)
const note = ref('')

/**
 * Searches the logs with the current expression and range.
 *
 * @returns a promise settled once the entries are shown.
 * @example
 * await search()
 */
async function search(): Promise<void> {
  invalid.value = ''
  error.value = ''
  try {
    new RegExp(pattern.value, 'i')
  } catch {
    // Like the List page: nothing is shown, and the expression is flagged.
    invalid.value = 'This search expression is not valid.'
    found.value = []
    return
  }
  const start = new Date(from.value).getTime()
  const end = new Date(to.value).getTime()
  if (Number.isNaN(start) || Number.isNaN(end)) {
    error.value = 'Choose the start and the end of the range.'
    found.value = []
    return
  }
  try {
    found.value = await searchLogs(pattern.value, start, end + 59_999)
    searched.value = true
    console.debug('[template] Searched the logs')
  } catch (reason) {
    console.error('[template] The logs could not be searched:', reason)
    invalid.value = String(reason)
    found.value = []
  }
}

/**
 * Opens the clear dialog.
 *
 * @example
 * openClear()
 */
function openClear(): void {
  note.value = ''
  clearMode.value = 'all'
  before.value = toInput(Date.now() - 86_400_000)
  confirming.value = false
  clearing.value = true
}

/**
 * Deletes the logs the dialog chose, once it was confirmed.
 *
 * @returns a promise settled once they are deleted or the reason is shown.
 * @example
 * await confirmClear()
 */
async function confirmClear(): Promise<void> {
  try {
    const limit = new Date(before.value).getTime()
    if (clearMode.value === 'before' && Number.isNaN(limit)) {
      error.value = 'Choose the date and time.'
      return
    }
    const removed = await clearLogs(
      clearMode.value === 'all' ? { kind: 'all' } : { kind: 'before', at: limit }
    )
    console.info('[template] The user cleared the logs')
    note.value = `${removed} log entr${removed === 1 ? 'y' : 'ies'} deleted.`
    clearing.value = false
    await search()
  } catch (reason) {
    console.error('[template] The logs could not be cleared:', reason)
    error.value = String(reason)
  }
}

watch([pattern, from, to], () => void search())
onMounted(() => {
  const now = Date.now()
  to.value = toInput(now)
  from.value = toInput(now - WINDOW)
  void search()
})
console.debug('[template] Showing the logs')
</script>

<template>
  <div class="settings-logs">
    <div class="logs-filters">
      <label class="logs-field logs-search">
        Search (regular expression)
        <input v-model="pattern" type="search" placeholder="error|failed" />
      </label>
      <label class="logs-field">
        From
        <input v-model="from" type="datetime-local" />
      </label>
      <label class="logs-field">
        To
        <input v-model="to" type="datetime-local" />
      </label>
      <label class="logs-field">
        Minimum level
        <select v-model="minLevel" data-test="min-level">
          <option value="ERROR">Error</option>
          <option value="WARN">Warning</option>
          <option value="INFO">Info</option>
          <option value="DEBUG">Debug</option>
          <option value="TRACE">Trace (all)</option>
        </select>
      </label>
      <button type="button" class="logs-button" @click="search">Refresh</button>
      <button type="button" class="logs-button" @click="openClear">Clear logs…</button>
    </div>
    <p v-if="invalid" class="logs-error" role="alert">{{ invalid }}</p>
    <p v-if="error" class="logs-error" role="alert">{{ error }}</p>
    <p v-if="note" class="logs-note" role="status">{{ note }}</p>

    <div v-if="clearing" class="logs-dialog" role="dialog" aria-label="Clear logs">
      <template v-if="!confirming">
        <label><input v-model="clearMode" type="radio" value="all" /> Delete all logs</label>
        <label>
          <input v-model="clearMode" type="radio" value="before" /> Delete logs older than
          <input v-model="before" type="datetime-local" :disabled="clearMode !== 'before'" />
        </label>
        <div class="logs-actions">
          <button type="button" class="logs-button" @click="confirming = true">Continue</button>
          <button type="button" class="logs-button" @click="clearing = false">Cancel</button>
        </div>
      </template>
      <template v-else>
        <p>
          {{ clearMode === 'all' ? 'Delete all the logs?' : 'Delete the logs older than this date?' }}
          This cannot be undone.
        </p>
        <div class="logs-actions">
          <button type="button" class="logs-button" @click="confirmClear">Delete the logs</button>
          <button type="button" class="logs-button" @click="clearing = false">Cancel</button>
        </div>
      </template>
    </div>

    <p v-if="searched && !invalid && !entries.length" class="logs-empty">
      No log entry matches this search in this range and at this level.
    </p>
    <ul v-else class="logs-list">
      <li v-for="(entry, index) in entries" :key="`${entry.timestamp}-${index}`" class="log" :data-level="entry.level">
        <span class="log-time">{{ formatTime(entry.timestamp) }}</span>
        <span class="log-level">{{ entry.level }}</span>
        <span class="log-target">{{ entry.target }}</span>
        <span class="log-message">{{ entry.message }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.settings-logs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.logs-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
.logs-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.logs-search {
  flex: 1 1 100%;
}
.logs-dialog {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--color-accent);
  border-radius: 8px;
  background: var(--color-surface);
}
.logs-dialog p {
  margin: 0;
}
.logs-actions {
  display: flex;
  gap: 8px;
}
.logs-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-family: monospace;
  font-size: 12px;
}
.log {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--color-surface);
}
.log-time,
.log-target {
  color: var(--color-text-muted);
}
.log-message {
  flex: 1 1 100%;
}
.log-level {
  min-width: 3.5rem;
  color: var(--color-accent);
}
.log[data-level='ERROR'] .log-message,
.log[data-level='WARN'] .log-message {
  font-weight: 700;
}
.logs-empty,
.logs-note {
  margin: 0;
}
.logs-empty {
  color: var(--color-text-muted);
}
.logs-error {
  margin: 0;
  color: var(--color-accent);
}
.logs-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.logs-button:hover {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
</style>
