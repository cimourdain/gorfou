/**
 * What the application adds to the template's themes, so that its own pages look right whichever
 * theme the user picks: a token of its own, `--app-heading` (the home page's title), with a value
 * in some themes and the accent color as its fallback in the others; an override of one of the
 * template's values in one theme; and the style rule that uses the token. Nothing here changes the
 * template, and a template update keeps it.
 *
 * Exports `themeExtension`.
 */
import type { ThemeExtension } from '@template/frontend'

/** The application's tokens, overrides and style rules. */
export const themeExtension: ThemeExtension = {
  tokens: [
    {
      name: '--app-heading',
      label: "The home page's title",
      fallback: '--color-accent',
      values: {
        'catppuccin-frappe': '#ca9ee6', // mauve
        'catppuccin-latte': '#8839ef', // mauve
        'catppuccin-macchiato': '#c6a0f6', // mauve
        'catppuccin-mocha': '#cba6f7', // mauve
        'gruvbox-light': '#8f3f71' // faded purple
      }
    }
  ],
  // Tokyo Night's scrollbar is a little brighter than the template's.
  overrides: { 'tokyo-night': { '--color-scrollbar': '#565f89' } },
  styles: 'main.container > h1 { color: var(--app-heading); }'
}
