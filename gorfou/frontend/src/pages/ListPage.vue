<script setup lang="ts">
/**
 * The template's `list` page: the application's elements as simple rows, labelled from its list
 * definition, narrowed by a regular-expression search (its text is in the address, see
 * `useListState`). Shows a loading state, an empty state and a message when the elements can't be
 * read. An application without a definition gets an empty page.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref } from 'vue'
import { listElements } from '../commands'
import { labelOf, useListDefinition, type ListElement } from '../list/definition'
import { useListState } from '../list/listState'
import { compileSearch, searchElements } from '../list/search'

const definition = useListDefinition()
const state = useListState()
const elements = ref<ListElement[]>([])
const loading = ref(true)
const failure = ref('')

const search = computed(() => compileSearch(state.search, definition?.searchedFields ?? []))
const shown = computed(() => searchElements(elements.value, search.value))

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
    <ul v-else class="list-rows">
      <li v-for="element in shown" :key="element.id" class="list-row">
        <strong>{{ element.title }}</strong>
        <span v-for="attribute in definition.structure.attributes" :key="attribute.key">
          {{ attribute.label }}: {{ labelOf(element.values[attribute.key]) }}
        </span>
      </li>
    </ul>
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
.list-rows {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
}
.list-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--color-border);
}
</style>
