/**
 * The template's frontend package, `@template/frontend`: what its entry point, `src/main.ts`,
 * starts, and the application folder extends. A template update replaces it: don't edit it in a
 * repository created from the template.
 *
 * Exports `startApp`, `createTemplateApp` and `useAppEntries` (the application), the entry types,
 * `AppEntryError`, `resolveEntries` and `resolveMenu` (the lists and the menu), `templatePages` and
 * `templateSettingsSections` (the template's lists), `isPortable` and `listElements` (commands), the list contract (`ListDefinition`, `useListState`, `compileSearch`), `createLogger` (the logger), and
 * `createAppRouter`, `pageRoutes` and `pagePath` (the routes), and `useSidebar` (the sidebar's
 * groups), and `THEME_TOKENS`, `missingTokens` and the theme types. The build flavors are in the
 * `@template/frontend/appFlavor` entry, usable outside the browser.
 */
export { createTemplateApp, startApp, type StartedApp } from './app'
export { useAppEntries, type AppEntries } from './appEntries'
export {
  AppEntryError,
  resolveEntries,
  resolveMenu,
  type MenuDefinition,
  type ResolvedMenu,
  type AppCustomization,
  type AppEntry,
  type EntryCustomization,
  type PageDefinition,
  type SettingsSectionDefinition
} from './entries'
export {
  collectionGet,
  collectionPut,
  collectionRemove,
  isPortable,
  listElements,
  storageDelete,
  storageLoad,
  storageSave,
  type Collection,
  type CollectionItem
} from './commands'
export {
  imageKey,
  imagesOf,
  labelOf,
  type ListValue,
  TITLE_FIELD,
  useListDefinition,
  type AttributeType,
  type ListAttribute,
  type ListDefinition,
  type ListElement,
  type ListStructure,
  type ActionProblem,
  type ActionResult,
  type ElementAction,
  type FilterState,
  type FilterValue,
  type SortDirection,
  type SortEntry,
  sortSettings,
  type ViewMode,
  VIEW_MODES,
  viewSettings
} from './list/definition'
export {
  defaultsOf,
  stateFromQuery,
  stateToQuery,
  useListState,
  type ListDefaults,
  type ListState
} from './list/listState'
export {
  activeFilters,
  cycleValue,
  distinctValues,
  filterElements,
  isRange,
  isSet
} from './list/filter'
export {
  createListSession,
  presetId,
  useListSession,
  type ListSession,
  type Preset
} from './list/presets'
export { directionLabels, sortElements } from './list/sort'
export { searchModesOf, DEFAULT_SEARCH_MODE, type SearchMode } from './list/definition'
export { compileSearch, searchElements, type Search } from './list/search'
export { createLogger, type Logger } from './logger'
export {
  createSidebar,
  SIDEBAR_GROUPS,
  useSidebar,
  type Sidebar,
  type SidebarGroup,
  type SidebarItem
} from './sidebar'
export {
  THEME_TOKENS,
  checkExtension,
  missingTokens,
  resolveTokens,
  ThemeExtensionError,
  type AppTheme,
  type AppTokenDefinition,
  type ThemeExtension,
  type ThemeScheme,
  type ThemeToken
} from './theme'
export { DEFAULT_THEME_ID, INCLUDED_THEMES } from './themes'
export { createThemeStore, useThemeStore, type CustomTheme, type ThemeStore } from './themeStore'
export { svgIcon } from './icons'
export { createAppRouter, pagePath, pageRoutes } from './router'
export { templatePages, templateSettingsSections } from './templateEntries'
export { aboutFromIdentity, emojiIcon, type AboutIdentity, type AboutInfo } from './about'
export { default as AboutPage } from './pages/AboutPage.vue'
export { createUpdateStore, useUpdateStore, type UpdateStore } from './updateStore'
