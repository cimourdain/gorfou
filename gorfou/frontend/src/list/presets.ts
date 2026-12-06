/**
 * The List page's presets and its own remembered state. A preset is a named copy of the page's whole
 * state (`ListState`), saved through the template's storage as the `presets` collection. The List
 * page keeps its own state in memory while the window is open (`memory`); a preset's page starts from
 * the preset's state and never writes to that memory.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `Preset` and `ListSession` types, `presetId`, `createListSession`, `LIST_SESSION`
 * and `useListSession`.
 */
import { inject, ref, type InjectionKey, type Ref } from 'vue'
import { collectionGet, collectionPut, collectionRemove } from '../commands'
import type { Sidebar } from '../sidebar'
import type { ListState } from './listState'

/** The collection the presets are saved in (`presets.json`). */
const COLLECTION = 'presets'

/** A saved preset. */
export interface Preset {
  /** Its stable identifier, made from its name. */
  id: string
  /** Its name. */
  name: string
  /** The page's state it restores. */
  state: ListState
}

/** The presets and the List page's own state. */
export interface ListSession {
  /** The presets, in the order they were first saved. */
  presets: Ref<readonly Preset[]>
  /** `true` once the saved presets are loaded (or failed to). */
  loaded: Ref<boolean>
  /** The List page's own state, kept while the window is open; `null` before its first visit. */
  memory: { list: ListState | null }
  /** Loads the saved presets and lists them in the sidebar. */
  load(): Promise<void>
  /** Saves the state under a name; an existing name is replaced. Resolves to the preset. */
  save(name: string, state: ListState): Promise<Preset>
  /** Replaces the state of a preset. */
  update(id: string, state: ListState): Promise<void>
  /** Deletes a preset. */
  remove(id: string): Promise<void>
}

/**
 * Makes a preset's identifier from its name: lowercase letters and digits, joined by dashes.
 *
 * @param name - the name the user typed.
 * @returns the identifier; `preset` for a name without letters or digits.
 * @example
 * presetId('My Filters!') // 'my-filters'
 */
export function presetId(name: string): string {
  const id = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return /^[a-z]/.test(id) ? id : id === '' ? 'preset' : `preset-${id}`
}

/**
 * Creates the session.
 *
 * @param sidebar - the sidebar whose `presets` group lists the presets.
 * @returns the session, with no preset until `load` is called.
 * @example
 * const session = createListSession(createSidebar())
 */
export function createListSession(sidebar: Sidebar): ListSession {
  const presets = ref<readonly Preset[]>([])
  const loaded = ref(false)
  const memory: { list: ListState | null } = { list: null }

  /** Shows the presets in the sidebar. */
  function show(): void {
    sidebar.setItems(
      'presets',
      presets.value.map((p) => ({ id: p.id, label: p.name, to: `/list/presets/${p.id}` }))
    )
  }

  /** Copies a state, so that a preset never shares objects with the page. */
  const copy = (state: ListState): ListState => structuredClone(JSON.parse(JSON.stringify(state)))

  return {
    presets,
    loaded,
    memory,
    async load() {
      console.debug('[template] Loading the presets')
      try {
        const { items } = await collectionGet(COLLECTION)
        presets.value = items.flatMap((item) => {
          const data = item.data as { name?: unknown; state?: unknown } | null
          return data && typeof data.name === 'string' && data.state
            ? [{ id: item.id, name: data.name, state: data.state as ListState }]
            : []
        })
        console.info(`[template] Loaded ${presets.value.length} preset(s)`)
      } catch (error) {
        console.error('[template] The presets could not be loaded:', error)
      } finally {
        loaded.value = true
        show()
      }
    },
    async save(name, state) {
      const preset: Preset = { id: presetId(name), name: name.trim(), state: copy(state) }
      console.info('[template] Saving a preset')
      await collectionPut(COLLECTION, preset.id, { name: preset.name, state: preset.state })
      const others = presets.value.filter((p) => p.id !== preset.id)
      const index = presets.value.findIndex((p) => p.id === preset.id)
      presets.value =
        index < 0
          ? [...others, preset]
          : [...others.slice(0, index), preset, ...others.slice(index)]
      show()
      return preset
    },
    async update(id, state) {
      const preset = presets.value.find((p) => p.id === id)
      if (!preset) throw new Error(`Unknown preset "${id}".`)
      console.info('[template] Updating a preset')
      const next = { ...preset, state: copy(state) }
      await collectionPut(COLLECTION, id, { name: next.name, state: next.state })
      presets.value = presets.value.map((p) => (p.id === id ? next : p))
    },
    async remove(id) {
      console.info('[template] Deleting a preset')
      await collectionRemove(COLLECTION, id)
      presets.value = presets.value.filter((p) => p.id !== id)
      show()
    }
  }
}

/** The key the application provides its session under. */
export const LIST_SESSION: InjectionKey<ListSession> = Symbol('list-session')

/**
 * Reads, from a component's setup, the List page's session.
 *
 * @returns the session, or `null` outside an application created by `createTemplateApp`.
 * @example
 * const session = useListSession()
 */
export function useListSession(): ListSession | null {
  return inject(LIST_SESSION, null)
}
