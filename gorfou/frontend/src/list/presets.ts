/**
 * The List page's presets and its own remembered state. A preset is a named copy of the page's whole
 * state (`ListState`), saved through the template's storage as the `presets` collection. The List
 * page keeps its own state in memory while the window is open (`memory`); a preset's page starts from
 * the preset's state and never writes to that memory.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `Preset`, `PresetSettings` and `ListSession` types, `presetId`, `createListSession`, `LIST_SESSION`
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
  /** Whether the sidebar lists it; `true` for a preset saved before this setting existed. */
  showInSidebar: boolean
  /** The name the sidebar shows instead of `name`, when set. */
  sidebarName?: string
  /** Its place among the presets, from the first; also the sidebar's order. */
  order: number
}

/** What Settings → Presets changes of a preset, besides its state. */
export interface PresetSettings {
  /** Whether the sidebar lists it. */
  showInSidebar?: boolean
  /** The name the sidebar shows, `''` to show its own name. */
  sidebarName?: string
}

/** The presets and the List page's own state. */
export interface ListSession {
  /** The presets, in their order (the sidebar's order too). */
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
  /** Changes whether the sidebar lists a preset and under which name. */
  configure(id: string, settings: PresetSettings): Promise<void>
  /** Moves a preset one place up (`-1`) or down (`1`); nothing at either end. */
  move(id: string, direction: -1 | 1): Promise<void>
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

  /** Shows in the sidebar the presets that are to be listed, under their sidebar name. */
  function show(): void {
    sidebar.setItems(
      'presets',
      presets.value
        .filter((p) => p.showInSidebar)
        .map((p) => ({ id: p.id, label: p.sidebarName || p.name, to: `/list/presets/${p.id}` }))
    )
  }

  /** The data a preset is saved as. */
  const dataOf = (p: Preset) => ({
    name: p.name,
    state: p.state,
    showInSidebar: p.showInSidebar,
    ...(p.sidebarName ? { sidebarName: p.sidebarName } : {}),
    order: p.order
  })

  /** Replaces a preset in the list, saved first. */
  async function store(next: Preset): Promise<void> {
    await collectionPut(COLLECTION, next.id, dataOf(next))
    presets.value = presets.value.map((p) => (p.id === next.id ? next : p))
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
        const read = items.flatMap((item, index) => {
          const data = item.data as {
            name?: unknown
            state?: unknown
            showInSidebar?: unknown
            sidebarName?: unknown
            order?: unknown
          } | null
          return data && typeof data.name === 'string' && data.state
            ? [
                {
                  id: item.id,
                  name: data.name,
                  state: data.state as ListState,
                  showInSidebar: data.showInSidebar !== false,
                  sidebarName: typeof data.sidebarName === 'string' ? data.sidebarName : undefined,
                  // A preset saved before the order existed keeps its place in the file.
                  order: typeof data.order === 'number' ? data.order : index
                }
              ]
            : []
        })
        // Stable: presets of the same order keep their place in the file.
        presets.value = read
          .map((p, index) => ({ p, index }))
          .sort((a, b) => a.p.order - b.p.order || a.index - b.index)
          .map(({ p }) => p)
        console.info(`[template] Loaded ${presets.value.length} preset(s)`)
      } catch (error) {
        console.error('[template] The presets could not be loaded:', error)
      } finally {
        loaded.value = true
        show()
      }
    },
    async save(name, state) {
      const id = presetId(name)
      const former = presets.value.find((p) => p.id === id)
      const preset: Preset = {
        ...(former ?? {
          showInSidebar: true,
          order: presets.value.reduce((last, p) => Math.max(last, p.order), -1) + 1
        }),
        id,
        name: name.trim(),
        state: copy(state)
      }
      console.info('[template] Saving a preset')
      await collectionPut(COLLECTION, preset.id, dataOf(preset))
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
      await store(next)
    },
    async configure(id, settings) {
      const preset = presets.value.find((p) => p.id === id)
      if (!preset) throw new Error(`Unknown preset "${id}".`)
      console.info('[template] Changing the sidebar settings of a preset')
      await store({
        ...preset,
        showInSidebar: settings.showInSidebar ?? preset.showInSidebar,
        sidebarName:
          settings.sidebarName === undefined
            ? preset.sidebarName
            : settings.sidebarName.trim() || undefined
      })
      show()
    },
    async move(id, direction) {
      const index = presets.value.findIndex((p) => p.id === id)
      const other = presets.value[index + direction]
      if (index < 0 || !other) return
      console.info('[template] Moving a preset')
      const preset = presets.value[index]
      // The two presets swap their places, and both are saved.
      await store({ ...preset, order: other.order })
      await store({ ...other, order: preset.order })
      const next = [...presets.value]
      ;[next[index], next[index + direction]] = [next[index + direction], next[index]]
      presets.value = next
      show()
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
