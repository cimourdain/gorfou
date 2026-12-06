<script setup lang="ts">
/**
 * The template's `list` page: the application's elements as simple rows, labelled from its list
 * definition, narrowed by a regular-expression search (its text is in the address, see
 * `useListState`), in a grid of cards or a table, with a View menu choosing the shown attributes and a Sort menu choosing the order.
 * Shows a loading state, an empty state and a message when the elements can't be
 * read. An application without a definition gets an empty page.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref } from 'vue'
import { listElements } from '../commands'
import {
  labelOf,
  useListDefinition,
  sortSettings,
  viewSettings,
  type ListAttribute,
  type ListElement
} from '../list/definition'
import { directionLabels, sortElements } from '../list/sort'
import { useListState } from '../list/listState'
import { compileSearch, searchElements } from '../list/search'

const definition = useListDefinition()
const state = useListState(definition)
const view = definition ? viewSettings(definition) : null
const elements = ref<ListElement[]>([])
const loading = ref(true)
const failure = ref('')

/** The attributes the View menu shows, in the structure's order. */
const shownAttributes = computed<ListAttribute[]>(
  () => view?.attributes.filter((a) => state.visible.includes(a.key)) ?? []
)

/**
 * Shows or hides an attribute, keeping the structure's order.
 *
 * @param key - the attribute's key.
 * @example
 * toggleAttribute('owner')
 */
function toggleAttribute(key: string): void {
  console.info('[template] The user changed the shown attributes')
  const wanted = state.visible.includes(key)
    ? state.visible.filter((k) => k !== key)
    : [...state.visible, key]
  state.visible = (view?.attributes ?? []).map((a) => a.key).filter((k) => wanted.includes(k))
}

const search = computed(() => compileSearch(state.search, definition?.searchedFields ?? []))
const sorting = definition ? sortSettings(definition) : null
const shown = computed(() =>
  definition
    ? sortElements(searchElements(elements.value, search.value), state.sort, definition.structure)
    : []
)

/** The sort criteria, the used ones first in their order, then the others. */
const sortRows = computed(() => {
  const criteria = sorting?.criteria ?? []
  const used = state.sort.flatMap((entry) => {
    const criterion = criteria.find((c) => c.key === entry.key)
    return criterion ? [{ ...criterion, used: true, direction: entry.direction }] : []
  })
  const others = criteria
    .filter((c) => !state.sort.some((e) => e.key === c.key))
    .map((c) => ({ ...c, used: false, direction: 'asc' as const }))
  return [...used, ...others]
})

/**
 * Uses a criterion (ascending, last in the tie-break order) or stops using it.
 *
 * @param key - the criterion's key.
 * @example
 * toggleSort('size')
 */
function toggleSort(key: string): void {
  console.info('[template] The user changed the sort order')
  state.sort = state.sort.some((e) => e.key === key)
    ? state.sort.filter((e) => e.key !== key)
    : [...state.sort, { key, direction: 'asc' }]
}

/**
 * Flips the direction of a used criterion.
 *
 * @param key - the criterion's key.
 * @example
 * flipSort('size')
 */
function flipSort(key: string): void {
  console.info('[template] The user flipped a sort direction')
  state.sort = state.sort.map((e) =>
    e.key === key ? { key, direction: e.direction === 'asc' ? 'desc' : 'asc' } : e
  )
}

/**
 * Moves a used criterion earlier or later in the tie-break order.
 *
 * @param key - the criterion's key.
 * @param by - -1 for earlier, 1 for later.
 * @example
 * moveSort('size', -1)
 */
function moveSort(key: string, by: -1 | 1): void {
  console.info('[template] The user moved a sort criterion')
  const order = [...state.sort]
  const from = order.findIndex((e) => e.key === key)
  const to = from + by
  if (from < 0 || to < 0 || to >= order.length) return
  ;[order[from], order[to]] = [order[to], order[from]]
  state.sort = order
}

onMounted(async () => {
  if (!definition) {
    console.warn('[template] The application declared no list definition')
    loading.value = false
    return
  }
  try {
    elements.value = await listElements()
    console.info(`[template] Showing ${elements.value.length} element(s)`)
  } catch (error) {
    console.error('[template] The elements could not be read:', error)
    failure.value = String(error)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <main v-if="definition" class="list-page">
    <div class="list-toolbar">
      <div v-if="view && view.modes.length > 1" role="group" aria-label="Layout">
        <button
          v-for="mode in view.modes"
          :key="mode"
          type="button"
          :aria-pressed="state.view === mode"
          @click="state.view = mode"
        >
          {{ mode === 'grid' ? 'Grid' : 'List' }}
        </button>
      </div>
      <details v-if="sorting && sorting.criteria.length > 0" class="list-sort-menu">
        <summary>Sort</summary>
        <div v-for="(row, index) in sortRows" :key="row.key" class="list-sort-row">
          <label>
            <input type="checkbox" :checked="row.used" @change="toggleSort(row.key)" />
            {{ row.label }}
          </label>
          <template v-if="row.used">
            <button type="button" @click="flipSort(row.key)">
              {{ directionLabels(row.type)[row.direction] }}
            </button>
            <button
              type="button"
              :aria-label="`Sort ${row.label} earlier`"
              :disabled="index === 0"
              @click="moveSort(row.key, -1)"
            >
              ↑
            </button>
            <button
              type="button"
              :aria-label="`Sort ${row.label} later`"
              :disabled="index === state.sort.length - 1"
              @click="moveSort(row.key, 1)"
            >
              ↓
            </button>
          </template>
        </div>
      </details>
      <details v-if="view && view.attributes.length > 0" class="list-view-menu">
        <summary>View</summary>
        <label v-for="attribute in view.attributes" :key="attribute.key">
          <input
            type="checkbox"
            :checked="state.visible.includes(attribute.key)"
            @change="toggleAttribute(attribute.key)"
          />
          {{ attribute.label }}
        </label>
      </details>
    </div>
    <label class="list-search">
      Search
      <input v-model="state.search" type="search" placeholder="Regular expression" />
    </label>
    <p v-if="!search.valid" class="list-error" role="alert">
      Invalid regular expression: {{ search.error }}
    </p>
    <p v-if="loading" class="list-status">Loading…</p>
    <p v-else-if="failure" class="list-error" role="alert">
      The elements could not be read: {{ failure }}
    </p>
    <p v-else-if="elements.length === 0" class="list-status">Nothing to show yet.</p>
    <p v-else-if="search.valid && shown.length === 0" class="list-status">No match.</p>
    <ul v-else-if="state.view === 'grid'" class="list-grid" aria-label="Elements">
      <li v-for="element in shown" :key="element.id" class="list-card">
        <strong>{{ element.title }}</strong>
        <span v-for="attribute in shownAttributes" :key="attribute.key">
          {{ attribute.label }}: {{ labelOf(element.values[attribute.key]) }}
        </span>
      </li>
    </ul>
    <table v-else class="list-table" aria-label="Elements">
      <thead>
        <tr>
          <th>{{ definition.structure.titleLabel }}</th>
          <th v-for="attribute in shownAttributes" :key="attribute.key">{{ attribute.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="element in shown" :key="element.id" class="list-row">
          <td>{{ element.title }}</td>
          <td v-for="attribute in shownAttributes" :key="attribute.key">
            {{ labelOf(element.values[attribute.key]) }}
          </td>
        </tr>
      </tbody>
    </table>
  </main>
  <main v-else />
</template>

<style scoped>
.list-page {
  padding: 1rem;
  color: var(--color-text);
}
.list-search input {
  margin-left: 0.5rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  background: var(--color-background);
  color: var(--color-text);
}
.list-error {
  color: var(--color-accent);
}
.list-toolbar {
  display: flex;
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.list-toolbar button[aria-pressed='true'] {
  border-color: var(--color-accent);
  color: var(--color-accent);
}
.list-sort-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
.list-view-menu label {
  display: block;
}
.list-grid {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: 0.75rem;
}
.list-card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
}
.list-table {
  width: 100%;
  margin-top: 1rem;
  border-collapse: collapse;
}
.list-table th,
.list-table td {
  padding: 0.5rem;
  text-align: left;
  border-bottom: 1px solid var(--color-border);
}
</style>
