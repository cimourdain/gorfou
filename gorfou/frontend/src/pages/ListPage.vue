<script setup lang="ts">
/**
 * The template's `list` page: the application's elements as simple rows, labelled from its list
 * definition, narrowed by a regular-expression search (its text is in the address, see
 * `useListState`), in a grid of cards or a table, with a View menu choosing the shown attributes a Sort menu choosing the order and a Filter popover narrowing the elements.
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
  type FilterValue,
  type ListElement
} from '../list/definition'
import {
  activeFilters,
  cycleValue,
  distinctValues,
  filterElements,
  isRange,
  isSet
} from '../list/filter'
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
    ? sortElements(
        filterElements(
          searchElements(elements.value, search.value),
          state.filters,
          definition.structure
        ),
        state.sort,
        definition.structure
      )
    : []
)

/** The filter groups the definition declares, with the values the elements have. */
const filterGroups = computed(() =>
  (definition?.structure.attributes ?? [])
    .filter((a) => definition?.filters?.includes(a.key))
    .map((attribute) => ({
      attribute,
      range: attribute.type === 'number' || attribute.type === 'date',
      values: distinctValues(elements.value, attribute.key)
    }))
)
const filtersActive = computed(() => activeFilters(state.filters) > 0)

/**
 * Reads a categorical group of the state.
 *
 * @param key - the attribute's key.
 * @returns its included and excluded values.
 * @example
 * categorical('owner').include
 */
function categorical(key: string): { include: string[]; exclude: string[] } {
  const group = state.filters[key]
  return group && !isRange(group) ? group : { include: [], exclude: [] }
}

/**
 * Tells how a value stands in a categorical group.
 *
 * @param key - the attribute's key.
 * @param value - the value.
 * @returns `'include'`, `'exclude'` or `'unset'`.
 * @example
 * valueState('owner', 'Ada')
 */
function valueState(key: string, value: string): 'include' | 'exclude' | 'unset' {
  const group = categorical(key)
  return group.include.includes(value)
    ? 'include'
    : group.exclude.includes(value)
      ? 'exclude'
      : 'unset'
}

/**
 * Moves a value to its next state: unset, included, excluded, unset.
 *
 * @param key - the attribute's key.
 * @param value - the value.
 * @example
 * cycle('owner', 'Ada')
 */
function cycle(key: string, value: string): void {
  console.info('[template] The user changed a filter')
  setGroup(key, cycleValue(categorical(key), value))
}

/**
 * Sets one end of a range group.
 *
 * @param key - the attribute's key.
 * @param end - `min` or `max`.
 * @param text - the new end, `''` to open it.
 * @example
 * setEnd('size', 'min', '2')
 */
function setEnd(key: string, end: 'min' | 'max', text: string): void {
  console.info('[template] The user changed a filter')
  const group = state.filters[key]
  const range = group && isRange(group) ? group : { min: '', max: '' }
  setGroup(key, { ...range, [end]: text })
}

/**
 * Replaces a group, removing it when nothing is set in it.
 *
 * @param key - the attribute's key.
 * @param group - the new group.
 * @example
 * setGroup('owner', { include: [], exclude: [] })
 */
function setGroup(key: string, group: FilterValue): void {
  const next = { ...state.filters }
  if (isSet(group)) next[key] = group
  else delete next[key]
  state.filters = next
}

/**
 * Names a value for a chip: Yes or No for a boolean attribute, the value itself otherwise.
 *
 * @param type - the attribute's type.
 * @param value - the value.
 * @returns the chip's text.
 * @example
 * chipLabel('boolean', 'true') // 'Yes'
 */
function chipLabel(type: string, value: string): string {
  return type === 'boolean' ? (value === 'true' ? 'Yes' : 'No') : value
}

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
      <details v-if="filterGroups.length > 0" class="list-filter-menu">
        <summary :class="{ 'list-filter-active': filtersActive }">Filter</summary>
        <fieldset v-for="group in filterGroups" :key="group.attribute.key">
          <legend>{{ group.attribute.label }}</legend>
          <template v-if="group.range">
            <label>
              Min
              <input
                :type="group.attribute.type === 'date' ? 'date' : 'number'"
                :aria-label="`${group.attribute.label} minimum`"
                :value="
                  (state.filters[group.attribute.key] as { min?: string } | undefined)?.min ?? ''
                "
                @input="
                  setEnd(group.attribute.key, 'min', ($event.target as HTMLInputElement).value)
                "
              />
            </label>
            <label>
              Max
              <input
                :type="group.attribute.type === 'date' ? 'date' : 'number'"
                :aria-label="`${group.attribute.label} maximum`"
                :value="
                  (state.filters[group.attribute.key] as { max?: string } | undefined)?.max ?? ''
                "
                @input="
                  setEnd(group.attribute.key, 'max', ($event.target as HTMLInputElement).value)
                "
              />
            </label>
          </template>
          <template v-else>
            <button
              v-for="value in group.values"
              :key="value"
              type="button"
              class="list-chip"
              :class="`list-chip-${valueState(group.attribute.key, value)}`"
              :aria-pressed="valueState(group.attribute.key, value) !== 'unset'"
              @click="cycle(group.attribute.key, value)"
            >
              {{ valueState(group.attribute.key, value) === 'include' ? '✓ ' : '' }}
              {{ valueState(group.attribute.key, value) === 'exclude' ? '✕ ' : '' }}
              {{ chipLabel(group.attribute.type, value) }}
            </button>
          </template>
        </fieldset>
        <button v-if="filtersActive" type="button" @click="state.filters = {}">
          Clear filters
        </button>
      </details>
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
.list-filter-active {
  color: var(--color-accent);
  font-weight: bold;
}
.list-chip {
  margin: 0.125rem;
}
.list-chip-include {
  border-color: var(--color-accent);
  color: var(--color-accent);
}
.list-chip-exclude {
  border-style: dashed;
  text-decoration: line-through;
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
