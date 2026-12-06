# Themes

A theme gives a color to each **token**, a CSS custom property that every component reads (never a
literal color). The template defines the tokens, ships twelve themes and the Settings → Themes
section (gallery, previews, editor); an application adds its own themes, tokens and style rules in
its folder, and a template update keeps them.

## The tokens

| Token                | Used for                                                            |
| -------------------- | ------------------------------------------------------------------- |
| `--color-background` | The window's and the pages' background                              |
| `--color-surface`    | What stands out of the background: cards, rows, panels, the sidebar |
| `--color-text`       | The text                                                            |
| `--color-text-muted` | Secondary text: placeholders, hints, disabled controls              |
| `--color-accent`     | Links, the current page and what can be acted on                    |
| `--color-border`     | The lines between areas and around controls                         |
| `--color-hover`      | A control or an item under the pointer                              |
| `--color-selected`   | The current item of a list or a navigation                          |
| `--color-scrollbar`  | The scrollbars' thumb                                               |

## Your own themes

`customization.themes` lists the application's themes, shown after the template's twelve. Each one
has an `id`, a `name`, a `scheme` and a value for every token (`missingTokens(theme)` lists what is
missing; a test of `app/frontend/src/themes.test.ts` fails on a missing one):

```ts
// app/frontend/src/themes.ts
import type { AppTheme } from '@template/frontend'

export const forest: AppTheme = {
  id: 'forest',
  name: 'Forest',
  scheme: 'dark',
  tokens: {
    '--color-background': '#1b2b22',
    '--color-surface': '#22362a',
    '--color-text': '#dbe8dd',
    '--color-text-muted': '#9db5a3',
    '--color-accent': '#7fd48b',
    '--color-border': '#375a45',
    '--color-hover': '#2b4535',
    '--color-selected': '#375a45',
    '--color-scrollbar': '#4b7a5d'
  }
}
```

```ts
// app/frontend/src/customization.ts
export const customization: AppCustomization = { themes: [forest] }
```

## Your own tokens and style rules

`customization.themeExtension` adds, without touching `gorfou/`, tokens of your own (`--app-…`) with a
value per theme and a fallback to a template token, overrides of the template's values for one theme,
and style rules that use the tokens:

```ts
// app/frontend/src/themeExtension.ts
import type { ThemeExtension } from '@template/frontend'

export const themeExtension: ThemeExtension = {
  tokens: [
    {
      name: '--app-heading',
      label: "The home page's title",
      fallback: '--color-accent', // the value in a theme that gives none
      values: { 'catppuccin-frappe': '#ca9ee6', forest: '#c9f2cf' }
    }
  ],
  overrides: { 'tokyo-night': { '--color-scrollbar': '#565f89' } },
  styles: 'main.container > h1 { color: var(--app-heading); }'
}
```

The application's tokens appear in the editor, in both modes, in the gallery's previews, and are saved
with the custom themes. A theme the template adds later still works: its application tokens take their
fallback. The application stops at start with a `ThemeExtensionError` that says what to fix when a
token is not named `--app-…`, a fallback is not a template token, or a value or an override names
an unknown theme or token (`checkExtension` is exported for a test of your own).

## Saved data

The choice is saved as `theme.json` (`{ "selectedTheme": "<id>" }`) and the custom themes as
`custom-themes.json`, through `AppStorage` (see [Saving data](./storage.md)). A choice that names a
theme which no longer exists leaves the default theme. In code, `useThemeStore()` gives the store
(`themes`, `active`, `select(id)`, `createCustom(name, scheme, tokens)`, `deleteCustom(id)`).

## Previews

`ThemePreview.vue` draws five small mock pages, Home, List, Settings, About and the unlock prompt, with made-up data in the
colors of a theme; the gallery and the editor use it. A page added to the template adds its own mock
there.
