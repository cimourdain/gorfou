<script setup lang="ts">
/**
 * The template's `list` page: the application's elements as simple rows, labelled from its list
 * definition, narrowed by a regular-expression search (its text is in the address, see
 * `useListState`), in a grid of cards or a table, with a View menu choosing the shown attributes a Sort menu choosing the order, a Filter popover narrowing the elements and, when the application
 * declares actions, a selection to run them on.
 * Shows a loading state, an empty state and a message when the elements can't be
 * read. An application without a definition gets an empty page.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ImageCarousel from '../list/ImageCarousel.vue'
import FilterGroup from '../list/FilterGroup.vue'
import PopoverMenu from '../list/PopoverMenu.vue'
import TriStateCheckbox from '../list/TriStateCheckbox.vue'
import { BroomIcon, FilterIcon, SaveIcon, SortIcon, TrashIcon, ViewIcon } from '../list/listIcons'
import { listElements } from '../commands'
import {
  labelOf,
  searchModesOf,
  useListDefinition,
  sortSettings,
  viewSettings,
  type ListAttribute,
  type ActionProblem,
  type ElementAction,
  imageKey,
  imagesOf,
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
import { defaultsOf, useListState } from '../list/listState'
import { useListSession } from '../list/presets'
import { compileSearch, searchElements } from '../list/search'

const props = defineProps<{ presetId?: string }>()
const definition = useListDefinition()
const session = useListSession()
const router = useRouter()
const state = useListState(definition, props.presetId ?? null)
const preset = computed(() => session?.presets.value.find((p) => p.id === props.presetId))
const savePopover = ref<InstanceType<typeof PopoverMenu> | null>(null)
const deletePopover = ref<InstanceType<typeof PopoverMenu> | null>(null)
const presetName = ref('')
const presetError = ref('')
const view = definition ? viewSettings(definition) : null
const elements = ref<ListElement[]>([])
const loading = ref(true)
const failure = ref('')

/**
 * Gives the text of an attribute's tag for an element.
 *
 * @param element - the element.
 * @param attribute - the attribute.
 * @returns the tag's text, `null` for no tag, or `undefined` when the attribute is not a tag.
 * @example
 * tagText(element, sizeAttribute) // '12Mb'
 */
function tagText(element: ListElement, attribute: ListAttribute): string | null | undefined {
  const tag = definition?.tags?.[attribute.key]
  return tag ? tag(element.values[attribute.key]) : undefined
}

/** The attributes the View menu shows, in the structure's order. */
const shownAttributes = computed<ListAttribute[]>(
  () => view?.attributes.filter((a) => a.type !== 'images' && state.visible.includes(a.key)) ?? []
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

/** The search modes: the default one, then the application's. */
const searchModes = definition ? searchModesOf(definition) : []
/** The mode in use: the state's, or the default one when it is missing or unknown. */
const searchMode = computed(
  () => searchModes.find((m) => m.key === state.mode) ?? searchModes[0] ?? null
)
const search = computed(() => compileSearch(state.search, searchMode.value?.fields ?? []))

/**
 * Switches to the next search mode, wrapping around, and keeps the search text.
 *
 * @example
 * nextSearchMode() // default -> owner -> default
 */
function nextSearchMode(): void {
  const index = searchModes.findIndex((m) => m.key === searchMode.value?.key)
  const next = searchModes[(index + 1) % searchModes.length]
  console.info(`[template] Searching in "${next.label}"`)
  state.mode = next.key
}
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

const actions = definition?.actions ?? []
const itemActions = definition?.itemActions ?? []
const pictures = definition ? imageKey(definition) : null
/** Whether the View menu has the pictures ticked. */
const showPictures = computed(() => pictures !== null && state.visible.includes(pictures))

/**
 * Tells whether an element has at least one picture, and so a cover.
 *
 * @param element - the element to check.
 * @returns true when the definition has an images attribute and the element holds an address.
 * @example
 * hasPictures(element) // true for an element with images: ['a.png']
 */
function hasPictures(element: ListElement): boolean {
  return showPictures.value && imagesOf(element, pictures).length > 0
}
const selected = ref<Set<string>>(new Set())
const chosenAction = ref(actions[0]?.key ?? '')
const running = ref(false)
const report = ref<{
  label: string
  skipped: readonly ActionProblem[]
  failed: readonly ActionProblem[]
  error: string
} | null>(null)

const selectedElements = computed(() => shown.value.filter((e) => selected.value.has(e.id)))
const allSelected = computed(
  () => shown.value.length > 0 && selectedElements.value.length === shown.value.length
)
const someSelected = computed(() => selectedElements.value.length > 0 && !allSelected.value)

// An element that leaves the view leaves the selection, and a new layout starts from none.
watch(shown, (now) => {
  const visible = new Set(now.map((e) => e.id))
  const kept = [...selected.value].filter((id) => visible.has(id))
  if (kept.length !== selected.value.size) selected.value = new Set(kept)
})
watch(
  () => state.view,
  () => {
    selected.value = new Set()
  }
)

/**
 * Selects or unselects one element.
 *
 * @param id - the element's identifier.
 * @example
 * toggleSelected('element-01')
 */
function toggleSelected(id: string): void {
  const next = new Set(selected.value)
  if (!next.delete(id)) next.add(id)
  selected.value = next
}

/**
 * Selects every shown element, or unselects all when any is selected.
 *
 * @example
 * toggleAll()
 */
function toggleAll(): void {
  console.info('[template] The user changed the selection')
  selected.value =
    selectedElements.value.length > 0 ? new Set() : new Set(shown.value.map((e) => e.id))
}

/**
 * Runs the chosen action on the selected elements and keeps what it reports.
 *
 * @returns a promise settled when the action is done.
 * @example
 * await runAction()
 */
async function runAction(): Promise<void> {
  const action = actions.find((a) => a.key === chosenAction.value)
  if (!action || selectedElements.value.length === 0) return
  await execute(action, selectedElements.value)
}

/**
 * Runs an action on some elements and keeps what it reports; one run at a time.
 *
 * @param action - the action.
 * @param targets - the elements to run it on.
 * @returns a promise settled when the action is done.
 * @example
 * await execute(action, [element])
 */
async function execute(action: ElementAction, targets: readonly ListElement[]): Promise<void> {
  if (running.value) return
  console.info(`[template] Running the action "${action.key}" on ${targets.length} element(s)`)
  running.value = true
  try {
    const result = await action.run(targets)
    report.value = {
      label: action.label,
      skipped: result.skipped ?? [],
      failed: result.failed ?? [],
      error: ''
    }
  } catch (error) {
    console.error(`[template] The action "${action.key}" failed:`, error)
    report.value = { label: action.label, skipped: [], failed: [], error: String(error) }
  } finally {
    running.value = false
  }
}

/**
 * Saves the page's state as a preset under the typed name, replacing a preset of that name.
 *
 * @returns a promise settled when it is saved.
 * @example
 * await savePreset()
 */
async function savePreset(): Promise<void> {
  if (!session || presetName.value.trim() === '') return
  console.info('[template] The user saved a preset')
  try {
    await session.save(presetName.value, state)
    savePopover.value?.close()
    presetName.value = ''
    presetError.value = ''
  } catch (error) {
    console.error('[template] The preset could not be saved:', error)
    presetError.value = `The preset could not be saved: ${String(error)}`
  }
}

/**
 * Replaces the saved state of the preset being shown with the current one.
 *
 * @returns a promise settled when it is saved.
 * @example
 * await updatePreset()
 */
async function updatePreset(): Promise<void> {
  if (!session || !props.presetId) return
  console.info('[template] The user updated a preset')
  try {
    await session.update(props.presetId, state)
    presetError.value = ''
  } catch (error) {
    console.error('[template] The preset could not be updated:', error)
    presetError.value = `The preset could not be updated: ${String(error)}`
  }
}

/**
 * Deletes the preset being shown, after the confirmation, and goes back to the List page.
 *
 * @returns a promise settled when it is deleted.
 * @example
 * await deletePreset()
 */
async function deletePreset(): Promise<void> {
  if (!session || !props.presetId) return
  console.info('[template] The user deleted a preset')
  try {
    await session.remove(props.presetId)
    deletePopover.value?.close()
    await router.replace('/list')
  } catch (error) {
    console.error('[template] The preset could not be deleted:', error)
    presetError.value = `The preset could not be deleted: ${String(error)}`
  }
}

/**
 * Puts the search, the filters, the sort, the layout and the shown attributes back to their defaults.
 *
 * @example
 * resetState()
 */
function resetState(): void {
  console.info('[template] The user reset the list')
  Object.assign(state, defaultsOf(definition))
}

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
    <header class="list-header">
      <h2 class="list-preset-name">{{ preset ? preset.name : 'List' }}</h2>
    </header>

    <div class="list-toolbar">
      <div class="list-toolbar-left">
        <div class="list-search-box">
          <button
            v-if="searchModes.length > 1 && searchMode"
            type="button"
            class="icon-button list-search-mode"
            :title="`Searching by ${searchMode.label.toLowerCase()}: click to change`"
            :aria-label="`Search mode: ${searchMode.label}`"
            @click="nextSearchMode"
          >
            <component :is="searchMode.icon" />
          </button>
          <input
            v-model="state.search"
            type="search"
            class="list-title-search"
            :placeholder="
              searchMode && searchModes.length > 1
                ? `Search by ${searchMode.label.toLowerCase()}…`
                : 'Search…'
            "
            aria-label="Search"
          />
        </div>
        <div v-if="actions.length > 0" class="list-actions">
          <button type="button" class="list-select-all" @click="toggleAll">
            {{ selectedElements.length > 0 ? 'Unselect all' : 'Select all' }}
          </button>
          <template v-if="selectedElements.length > 0">
            <span class="list-selected-count">{{ selectedElements.length }} selected</span>
            <select v-model="chosenAction" aria-label="Action">
              <option v-for="action in actions" :key="action.key" :value="action.key">
                {{ action.label }}
              </option>
            </select>
            <button type="button" class="list-run" :disabled="running" @click="runAction">
              Run
            </button>
          </template>
        </div>
      </div>
      <div class="list-toolbar-right">
        <PopoverMenu
          v-if="filterGroups.length > 0"
          class="list-filter-menu"
          label="Filter"
          :active="filtersActive"
        >
          <template #icon><FilterIcon /></template>
          <h3 class="popover-title">Filters Settings</h3>
          <div class="filter-groups">
            <FilterGroup
              v-for="group in filterGroups"
              :key="group.attribute.key"
              :label="group.attribute.label"
              :active="isSet(state.filters[group.attribute.key])"
            >
              <template v-if="group.range">
                <label class="range-bound">
                  Min
                  <input
                    :type="group.attribute.type === 'date' ? 'date' : 'number'"
                    :aria-label="`${group.attribute.label} minimum`"
                    :value="
                      (state.filters[group.attribute.key] as { min?: string } | undefined)?.min ??
                      ''
                    "
                    @input="
                      setEnd(group.attribute.key, 'min', ($event.target as HTMLInputElement).value)
                    "
                  />
                </label>
                <label class="range-bound">
                  Max
                  <input
                    :type="group.attribute.type === 'date' ? 'date' : 'number'"
                    :aria-label="`${group.attribute.label} maximum`"
                    :value="
                      (state.filters[group.attribute.key] as { max?: string } | undefined)?.max ??
                      ''
                    "
                    @input="
                      setEnd(group.attribute.key, 'max', ($event.target as HTMLInputElement).value)
                    "
                  />
                </label>
              </template>
              <template v-else>
                <TriStateCheckbox
                  v-for="value in group.values"
                  :key="value"
                  class="list-chip"
                  :label="chipLabel(group.attribute.type, value)"
                  :state="valueState(group.attribute.key, value)"
                  @cycle="cycle(group.attribute.key, value)"
                />
              </template>
            </FilterGroup>
          </div>
          <button
            v-if="filtersActive"
            type="button"
            class="list-clear-filters"
            @click="state.filters = {}"
          >
            Clear filters
          </button>
        </PopoverMenu>

        <PopoverMenu
          v-if="sorting && sorting.criteria.length > 0"
          class="list-sort-menu"
          label="Sort"
        >
          <template #icon><SortIcon /></template>
          <h3 class="popover-title">Sort Settings</h3>
          <ol class="sort-rows">
            <li v-for="(row, index) in sortRows" :key="row.key" class="list-sort-row">
              <label class="sort-field-label">
                <input type="checkbox" :checked="row.used" @change="toggleSort(row.key)" />
                {{ row.label }}
              </label>
              <span v-if="row.used" class="sort-buttons">
                <button type="button" class="sort-direction-toggle" @click="flipSort(row.key)">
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
              </span>
            </li>
          </ol>
        </PopoverMenu>

        <PopoverMenu v-if="view" class="list-view-menu" label="View">
          <template #icon><ViewIcon /></template>
          <h3 class="popover-title">View Settings</h3>
          <fieldset v-if="view.modes.length > 1" class="popover-group">
            <legend>Mode</legend>
            <div class="view-toggle" role="group" aria-label="Layout">
              <button
                v-for="mode in view.modes"
                :key="mode"
                type="button"
                class="view-toggle-button"
                :class="{ 'view-toggle-button--active': state.view === mode }"
                :aria-pressed="state.view === mode"
                @click="state.view = mode"
              >
                {{ mode === 'grid' ? 'Grid' : 'List' }}
              </button>
            </div>
          </fieldset>
          <fieldset v-if="view.attributes.length > 0" class="popover-group">
            <legend>Fields</legend>
            <label v-for="attribute in view.attributes" :key="attribute.key" class="field-option">
              <input
                type="checkbox"
                :checked="state.visible.includes(attribute.key)"
                @change="toggleAttribute(attribute.key)"
              />
              {{ attribute.label }}
            </label>
          </fieldset>
        </PopoverMenu>

        <button
          v-if="session && !presetId"
          type="button"
          class="icon-button list-reset"
          aria-label="Reset"
          title="Reset the search, filters, sort and view"
          @click="resetState"
        >
          <BroomIcon />
        </button>

        <template v-if="session && presetId">
          <button
            type="button"
            class="icon-button list-update-preset"
            aria-label="Update preset"
            title="Update preset with the current view"
            @click="updatePreset"
          >
            <SaveIcon />
          </button>
          <PopoverMenu ref="deletePopover" label="Delete preset">
            <template #icon><TrashIcon /></template>
            <h3 class="popover-title">Delete “{{ preset?.name }}”?</h3>
            <p class="popover-note">This cannot be undone.</p>
            <button type="button" class="list-confirm-delete" @click="deletePreset">Delete</button>
          </PopoverMenu>
        </template>
        <PopoverMenu
          v-else-if="session"
          ref="savePopover"
          class="list-save-preset"
          label="Save preset"
        >
          <template #icon><SaveIcon /></template>
          <h3 class="popover-title">Save preset</h3>
          <form class="list-preset-form" @submit.prevent="savePreset">
            <input
              v-model="presetName"
              type="text"
              placeholder="Preset name"
              aria-label="Preset name"
            />
            <button type="submit" :disabled="presetName.trim() === ''">Save</button>
          </form>
        </PopoverMenu>
      </div>
    </div>

    <p v-if="presetError" class="list-error" role="alert">{{ presetError }}</p>
    <p v-if="!search.valid" class="list-error" role="alert">
      Invalid regular expression: {{ search.error }}
    </p>

    <div v-if="report" class="list-report" role="status">
      <p v-if="report.error">{{ report.label }} failed: {{ report.error }}</p>
      <p v-else-if="report.skipped.length + report.failed.length === 0">
        {{ report.label }}: done.
      </p>
      <template v-else>
        <p v-if="report.skipped.length">
          {{ report.label }} skipped {{ report.skipped.length }}:
          {{ report.skipped.map((p) => `${p.id} (${p.reason})`).join(', ') }}
        </p>
        <p v-if="report.failed.length">
          {{ report.label }} failed on {{ report.failed.length }}:
          {{ report.failed.map((p) => `${p.id} (${p.reason})`).join(', ') }}
        </p>
      </template>
    </div>

    <p v-if="loading" class="list-status">Loading…</p>
    <p v-else-if="failure" class="list-error" role="alert">
      The elements could not be read: {{ failure }}
    </p>
    <p v-else-if="elements.length === 0" class="list-status">Nothing to show yet.</p>
    <p v-else-if="search.valid && shown.length === 0" class="list-status">No match.</p>
    <ul v-else-if="state.view === 'grid'" class="list-grid" aria-label="Elements">
      <li v-for="element in shown" :key="element.id" class="list-card">
        <input
          v-if="actions.length > 0"
          type="checkbox"
          :class="{ 'list-card-check--flow': !showPictures }"
          :aria-label="`Select ${element.title}`"
          :checked="selected.has(element.id)"
          @change="toggleSelected(element.id)"
        />
        <ImageCarousel
          v-if="hasPictures(element)"
          :images="imagesOf(element, pictures)"
          :label="element.title"
        />
        <div v-else-if="showPictures" class="list-card-nocover" aria-hidden="true"></div>
        <strong class="list-card-title" :title="element.title">{{ element.title }}</strong>
        <template v-for="attribute in shownAttributes" :key="attribute.key">
          <span v-if="tagText(element, attribute) === undefined">
            {{ attribute.label }}: {{ labelOf(element.values[attribute.key]) }}
          </span>
          <span v-else-if="tagText(element, attribute) !== null" class="list-tag">
            {{ tagText(element, attribute) }}
          </span>
        </template>
        <div v-if="itemActions.length > 0" class="list-item-actions">
          <button
            v-for="action in itemActions"
            :key="action.key"
            type="button"
            class="list-item-action"
            :disabled="running"
            @click="execute(action, [element])"
          >
            {{ action.label }}
          </button>
        </div>
      </li>
    </ul>
    <table v-else class="list-table" aria-label="Elements">
      <thead>
        <tr>
          <th v-if="actions.length > 0">
            <input
              type="checkbox"
              aria-label="Select all"
              :checked="allSelected"
              :indeterminate="someSelected"
              @change="toggleAll"
            />
          </th>
          <th v-if="showPictures" class="list-thumb-cell"><span class="sr-only">Picture</span></th>
          <th>{{ definition.structure.titleLabel }}</th>
          <th v-for="attribute in shownAttributes" :key="attribute.key">{{ attribute.label }}</th>
          <th v-if="itemActions.length > 0">Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="element in shown" :key="element.id" class="list-row">
          <td v-if="actions.length > 0">
            <input
              type="checkbox"
              :aria-label="`Select ${element.title}`"
              :checked="selected.has(element.id)"
              @change="toggleSelected(element.id)"
            />
          </td>
          <td v-if="showPictures" class="list-thumb-cell">
            <img
              v-if="imagesOf(element, pictures).length > 0"
              class="list-thumb"
              :src="imagesOf(element, pictures)[0]"
              :alt="element.title"
            />
          </td>
          <td>{{ element.title }}</td>
          <td v-for="attribute in shownAttributes" :key="attribute.key">
            <template v-if="tagText(element, attribute) === undefined">
              {{ labelOf(element.values[attribute.key]) }}
            </template>
            <span v-else-if="tagText(element, attribute) !== null" class="list-tag">
              {{ tagText(element, attribute) }}
            </span>
          </td>
          <td v-if="itemActions.length > 0">
            <div class="list-item-actions">
              <button
                v-for="action in itemActions"
                :key="action.key"
                type="button"
                class="list-item-action"
                :disabled="running"
                @click="execute(action, [element])"
              >
                {{ action.label }}
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </main>
  <main v-else />
</template>

<style scoped>
/* The elements stand out of the page: a faint mix of the text color into the background. */
.list-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 24px;
  color: var(--color-text);
}
.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.list-header h2 {
  margin: 0;
}
.list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.list-toolbar-left,
.list-toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.list-toolbar-left {
  flex: 1;
  min-width: 0;
}
.list-toolbar-right {
  justify-content: flex-end;
}
.list-search-box {
  display: flex;
  flex: 0 1 262px;
  gap: 6px;
  min-width: 0;
}
.list-title-search {
  flex: 1 1 auto;
  min-width: 100px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text);
}
.icon-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.icon-button :deep(.icon) {
  width: 18px;
  height: 18px;
}
.icon-button:hover {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.list-title-search::placeholder {
  color: var(--color-text-muted);
}
.popover-title {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 600;
}
.popover-note {
  margin: 0 0 8px;
  font-size: 12px;
}
.filter-groups {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 240px;
}
.range-bound {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}
.range-bound input {
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text);
}
.list-clear-filters {
  margin-top: 8px;
}
.popover-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  margin: 0 0 8px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 8px 12px;
}
.popover-group legend {
  padding: 0 6px;
  font-size: 12px;
  text-transform: uppercase;
}
.view-toggle {
  display: flex;
}
.view-toggle-button--active {
  border-color: var(--color-accent);
  color: var(--color-accent);
}
.field-option,
.sort-field-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  white-space: nowrap;
}
.sort-rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.list-sort-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.sort-buttons {
  display: flex;
  gap: 4px;
}
.list-preset-form {
  display: flex;
  gap: 6px;
}
.list-actions {
  display: flex;
  flex-wrap: nowrap;
  white-space: nowrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.list-report {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  font-size: 13px;
}
.list-report {
  border-left: 3px solid var(--color-accent);
}
.list-report p {
  margin: 0;
}
.list-selected-count {
  font-weight: 600;
}
.list-error {
  margin: 0;
  color: var(--color-accent);
}
.list-status {
  margin: 0;
}
.list-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, 160px);
  gap: 12px;
}
.list-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
  font-size: 12px;
}
.list-card {
  position: relative;
}
.list-card > input[type='checkbox'] {
  position: absolute;
  top: 14px;
  left: 14px;
  z-index: 1;
}
/* Without covers to lie over, the checkbox takes its own line above the title. */
.list-card > input[type='checkbox'].list-card-check--flow {
  position: static;
  align-self: flex-start;
  margin: 0;
}
.list-card-nocover {
  flex: none;
  box-sizing: border-box;
  width: 100%;
  aspect-ratio: 2 / 3;
  border: 1px solid transparent;
}
.list-card:hover {
  border-color: var(--color-accent);
}
.list-card-title {
  overflow: hidden;
  font-size: 14px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.list-item-action {
  padding: 2px 8px;
  font-size: 12px;
}
.list-item-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
}
.list-thumb-cell {
  width: 48px;
}
.list-thumb {
  display: block;
  width: 40px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 4px;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
.list-tag {
  align-self: flex-start;
  display: inline-block;
  padding: 0 8px;
  line-height: 1.25;
  border: 1px solid var(--color-accent);
  border-radius: 999px;
  color: var(--color-accent);
  font-size: 12px;
  white-space: nowrap;
}
.list-table {
  width: 100%;
  border-collapse: collapse;
}
.list-table tbody tr {
  background: var(--color-surface);
}
.list-table th,
.list-table td {
  padding: 0.5rem;
  text-align: left;
  border-bottom: 1px solid var(--color-border);
}
</style>
