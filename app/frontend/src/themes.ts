/**
 * The application's own themes. Here one, "Gruvbox Light", from Gruvbox's published light palette
 * (https://github.com/morhetz/gruvbox): its `bg0` background, `fg1` text, faded blue accent and
 * `bg2` borders. The template's Story THM lists it after the template's themes.
 *
 * Exports `gruvboxLight` and `themes`.
 */
import type { AppTheme } from '@template/frontend'

/** The "Gruvbox Light" theme: a light scheme, with a value for every token. */
export const gruvboxLight: AppTheme = {
  id: 'gruvbox-light',
  name: 'Gruvbox Light',
  scheme: 'light',
  tokens: {
    '--color-background': '#fbf1c7', // bg0
    '--color-surface': '#f2e5bc', // bg0 soft
    '--color-text': '#3c3836', // fg1
    '--color-text-muted': '#7c6f64', // gray
    '--color-accent': '#076678', // faded blue
    '--color-border': '#d5c4a1', // bg2
    '--color-hover': '#ebdbb2', // bg1
    '--color-selected': '#d5c4a1', // bg2
    '--color-scrollbar': '#bdae93' // bg3
  }
}

/** The application's themes, in the order the themes' list shows them. */
export const themes: readonly AppTheme[] = Object.freeze([gruvboxLight])
