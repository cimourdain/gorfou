/**
 * The themes the user can choose from and the one in use: the template's included themes, the
 * application's own, and the custom ones the user made (saved through the template's storage as the
 * `custom-themes` collection). The choice is saved as the `theme` item and applied by setting the
 * theme's tokens on the document's root element, with the application's style rules (see
 * `ThemeExtension`) in a `<style>` element.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `CustomTheme` and `ThemeStore` types, `themeId`, `isTokenValue`, `createThemeStore`,
 * `THEME_STORE` and `useThemeStore`.
 */
import { computed, inject, ref, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import {
  collectionGet,
  collectionPut,
  collectionRemove,
  storageLoad,
  storageSave
} from './commands'
import {
  checkExtension,
  resolveTokens,
  THEME_TOKENS,
  type AppTheme,
  type ThemeExtension,
  type ThemeScheme
} from './theme'
import { DEFAULT_THEME_ID, INCLUDED_THEMES } from './themes'

/** The collection the custom themes are saved in (`custom-themes.json`). */
const COLLECTION = 'custom-themes'
/** The item that holds the selected theme (`theme.json`). */
const SELECTED = 'theme'

/** A theme the user made. */
export interface CustomTheme extends AppTheme {
  /** When it was last modified, in milliseconds since the Unix epoch. */
  modified: number
}

/** The themes and the one in use. */
export interface ThemeStore {
  /** The included themes, the application's, then the custom ones, in this order. */
  themes: ComputedRef<readonly AppTheme[]>
  /** The custom themes, in the order they were created. */
  custom: Ref<readonly CustomTheme[]>
  /** The identifier of the theme in use. */
  selectedId: Ref<string>
  /** The theme in use. */
  active: ComputedRef<AppTheme>
  /** The application's tokens and style rules. */
  extension: ThemeExtension
  /** Gives a theme's value for every token, the application's included. */
  tokensOf(theme: AppTheme): Record<string, string>
  /** Loads the saved choice and the custom themes, and applies the theme. */
  load(): Promise<void>
  /** Uses a theme, saves the choice and applies it. */
  select(id: string): Promise<void>
  /** Creates a custom theme, uses it and resolves to it. */
  createCustom(
    name: string,
    scheme: ThemeScheme,
    tokens: Record<string, string>
  ): Promise<CustomTheme>
  /** Deletes a custom theme; the default theme comes back when it was the one in use. */
  deleteCustom(id: string): Promise<void>
}

/**
 * Makes an identifier from a theme's name, unique among the existing ones.
 *
 * @param name - the name the user typed.
 * @param taken - the identifiers already used.
 * @returns lowercase letters, digits and dashes, starting with a letter, with a number added when
 * the identifier is taken.
 * @example
 * themeId('My Theme!', ['my-theme']) // 'my-theme-2'
 */
export function themeId(name: string, taken: readonly string[]): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'theme'
  const start = /^[a-z]/.test(base) ? base : `theme-${base}`
  let id = start
  for (let n = 2; taken.includes(id); n++) id = `${start}-${n}`
  return id
}

/**
 * Tells whether a text can be the value of a token: a CSS color for a template token, any text
 * without `;`, `{` or `}` for the application's.
 *
 * @param token - the token's name.
 * @param value - the value typed.
 * @returns `true` when the value is acceptable.
 * @example
 * isTokenValue('--color-accent', '#8caaee') // true
 * isTokenValue('--color-accent', 'blue; x') // false
 */
export function isTokenValue(token: string, value: string): boolean {
  const text = value.trim()
  if (text === '' || /[;{}]/.test(text)) return false
  if (!(THEME_TOKENS as readonly string[]).includes(token)) return true
  // A color is a hexadecimal value, a color function or a color keyword (letters only); the
  // browser, when it can, then says whether it really is one.
  const shape = /^(#[0-9a-f]{3,8}|[a-z][a-z-]*\([^)]*\)|[a-z]+)$/i
  if (!shape.test(text)) return false
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports('color', text)
  }
  return true
}

/**
 * Creates the themes store.
 *
 * @param applicationThemes - the application's own themes.
 * @param extension - what the application adds to the template's themes.
 * @returns the store; no custom theme and the default theme in use until `load` is called.
 * @throws {ThemeExtensionError} when the extension is invalid (see `checkExtension`).
 * @example
 * const store = createThemeStore([], {})
 */
export function createThemeStore(
  applicationThemes: readonly AppTheme[] = [],
  extension: ThemeExtension = {}
): ThemeStore {
  const custom = ref<readonly CustomTheme[]>([])
  const selectedId = ref(DEFAULT_THEME_ID)
  const base = [...INCLUDED_THEMES, ...applicationThemes]
  checkExtension(
    extension,
    base.map((theme) => theme.id)
  )
  const themes = computed<readonly AppTheme[]>(() => [...base, ...custom.value])
  const active = computed(
    () => themes.value.find((t) => t.id === selectedId.value) ?? INCLUDED_THEMES[0]
  )
  let styleElement: HTMLStyleElement | null = null

  /** Sets the active theme's tokens, color scheme and the application's rules on the page. */
  function apply(): void {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    for (const [name, value] of Object.entries(resolveTokens(active.value, extension))) {
      if (value) root.style.setProperty(name, value)
    }
    root.style.colorScheme = active.value.scheme
    if (extension.styles) {
      if (!styleElement) {
        styleElement = document.createElement('style')
        styleElement.dataset.appThemeStyles = ''
        document.head.append(styleElement)
      }
      styleElement.textContent = extension.styles
    }
    console.debug(`[template] Applied the theme ${active.value.id}`)
  }

  return {
    themes,
    custom,
    selectedId,
    active,
    extension,
    tokensOf: (theme) => resolveTokens(theme, extension),
    async load() {
      console.debug('[template] Loading the themes')
      try {
        const { items } = await collectionGet(COLLECTION)
        custom.value = items.flatMap((item) => {
          const data = item.data as Partial<AppTheme> | null
          return data &&
            typeof data.name === 'string' &&
            (data.scheme === 'light' || data.scheme === 'dark') &&
            data.tokens
            ? [
                {
                  id: item.id,
                  name: data.name,
                  scheme: data.scheme,
                  tokens: data.tokens,
                  modified: item.modified
                }
              ]
            : []
        })
        const saved = (await storageLoad(SELECTED)) as { selectedTheme?: unknown } | null
        if (typeof saved?.selectedTheme === 'string') selectedId.value = saved.selectedTheme
        // A theme that no longer exists leaves the default one.
        if (!themes.value.some((t) => t.id === selectedId.value))
          selectedId.value = DEFAULT_THEME_ID
        console.info(`[template] Loaded ${custom.value.length} custom theme(s)`)
      } catch (error) {
        console.error('[template] The themes could not be loaded:', error)
      }
      apply()
    },
    async select(id) {
      if (!themes.value.some((t) => t.id === id)) throw new Error(`Unknown theme "${id}".`)
      console.info('[template] The user chose a theme')
      selectedId.value = id
      apply()
      await storageSave(SELECTED, { selectedTheme: id })
    },
    async createCustom(name, scheme, tokens) {
      const id = themeId(
        name,
        themes.value.map((t) => t.id)
      )
      const theme: CustomTheme = {
        id,
        name: name.trim(),
        scheme,
        tokens: tokens as AppTheme['tokens'],
        modified: Date.now()
      }
      console.info('[template] Creating a custom theme')
      await collectionPut(COLLECTION, id, { name: theme.name, scheme, tokens })
      custom.value = [...custom.value, theme]
      await this.select(id)
      return theme
    },
    async deleteCustom(id) {
      if (!custom.value.some((t) => t.id === id)) throw new Error(`"${id}" is not a custom theme.`)
      console.info('[template] Deleting a custom theme')
      await collectionRemove(COLLECTION, id)
      custom.value = custom.value.filter((t) => t.id !== id)
      if (selectedId.value === id) await this.select(DEFAULT_THEME_ID)
    }
  }
}

/** The key the application provides its themes store under. */
export const THEME_STORE: InjectionKey<ThemeStore> = Symbol('theme-store')

/**
 * Reads, from a component's setup, the themes store.
 *
 * @returns the store.
 * @throws {Error} outside an application created by `createTemplateApp`.
 * @example
 * const themes = useThemeStore()
 */
export function useThemeStore(): ThemeStore {
  const store = inject(THEME_STORE, null)
  if (!store) throw new Error('useThemeStore needs an application created by createTemplateApp.')
  return store
}
