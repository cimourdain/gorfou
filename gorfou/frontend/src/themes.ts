/**
 * The template's twelve included themes, in the order the gallery shows them, each from its
 * palette's official published values: Catppuccin Frappé (the default), Latte, Macchiato and Mocha;
 * Nord Snow Storm, Frost and Aurora; Gruvbox Material dark and light; Tokyo Night, Tokyo Night Storm
 * and Tokyo Night Light. Each gives a value to every token of `theme.css`.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `INCLUDED_THEMES` and `DEFAULT_THEME_ID`.
 */
import type { AppTheme } from './theme'

/** The theme used when none is saved, or the saved one no longer exists. */
export const DEFAULT_THEME_ID = 'catppuccin-frappe'

/** The template's included themes. */
export const INCLUDED_THEMES: readonly AppTheme[] = Object.freeze([
  {
    id: 'catppuccin-frappe',
    name: 'Catppuccin Frappé',
    scheme: 'dark',
    tokens: {
      '--color-background': '#303446', // base
      '--color-surface': '#292c3c', // mantle
      '--color-text': '#c6d0f5', // text
      '--color-text-muted': '#a5adce', // subtext 0
      '--color-accent': '#8caaee', // blue
      '--color-border': '#51576d', // surface 1
      '--color-hover': '#414559', // surface 0
      '--color-selected': '#51576d', // surface 1
      '--color-scrollbar': '#626880' // surface 2
    }
  },
  {
    id: 'catppuccin-latte',
    name: 'Catppuccin Latte',
    scheme: 'light',
    tokens: {
      '--color-background': '#eff1f5', // base
      '--color-surface': '#e6e9ef', // mantle
      '--color-text': '#4c4f69', // text
      '--color-text-muted': '#6c6f85', // subtext 0
      '--color-accent': '#1e66f5', // blue
      '--color-border': '#bcc0cc', // surface 1
      '--color-hover': '#ccd0da', // surface 0
      '--color-selected': '#bcc0cc', // surface 1
      '--color-scrollbar': '#acb0be' // surface 2
    }
  },
  {
    id: 'catppuccin-macchiato',
    name: 'Catppuccin Macchiato',
    scheme: 'dark',
    tokens: {
      '--color-background': '#24273a', // base
      '--color-surface': '#1e2030', // mantle
      '--color-text': '#cad3f5', // text
      '--color-text-muted': '#a5adcb', // subtext 0
      '--color-accent': '#8aadf4', // blue
      '--color-border': '#494d64', // surface 1
      '--color-hover': '#363a4f', // surface 0
      '--color-selected': '#494d64', // surface 1
      '--color-scrollbar': '#5b6078' // surface 2
    }
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    scheme: 'dark',
    tokens: {
      '--color-background': '#1e1e2e', // base
      '--color-surface': '#181825', // mantle
      '--color-text': '#cdd6f4', // text
      '--color-text-muted': '#a6adc8', // subtext 0
      '--color-accent': '#89b4fa', // blue
      '--color-border': '#45475a', // surface 1
      '--color-hover': '#313244', // surface 0
      '--color-selected': '#45475a', // surface 1
      '--color-scrollbar': '#585b70' // surface 2
    }
  },
  {
    id: 'nord-snow-storm',
    name: 'Nord Snow Storm',
    scheme: 'light',
    tokens: {
      '--color-background': '#eceff4', // nord 6
      '--color-surface': '#e5e9f0', // nord 5
      '--color-text': '#2e3440', // nord 0
      '--color-text-muted': '#4c566a', // nord 3
      '--color-accent': '#5e81ac', // nord 10
      '--color-border': '#d8dee9', // nord 4
      '--color-hover': '#d8dee9', // nord 4
      '--color-selected': '#c9d1de', // nord 4, a step darker
      '--color-scrollbar': '#a8b1c2'
    }
  },
  {
    id: 'nord-frost',
    name: 'Nord Frost',
    scheme: 'dark',
    tokens: {
      '--color-background': '#2e3440', // nord 0
      '--color-surface': '#3b4252', // nord 1
      '--color-text': '#e5e9f0', // nord 5
      '--color-text-muted': '#d8dee9', // nord 4
      '--color-accent': '#88c0d0', // nord 8, frost
      '--color-border': '#4c566a', // nord 3
      '--color-hover': '#434c5e', // nord 2
      '--color-selected': '#4c566a', // nord 3
      '--color-scrollbar': '#4c566a' // nord 3
    }
  },
  {
    id: 'nord-aurora',
    name: 'Nord Aurora',
    scheme: 'dark',
    tokens: {
      '--color-background': '#2e3440', // nord 0
      '--color-surface': '#3b4252', // nord 1
      '--color-text': '#eceff4', // nord 6
      '--color-text-muted': '#d8dee9', // nord 4
      '--color-accent': '#a3be8c', // nord 14, aurora green
      '--color-border': '#4c566a', // nord 3
      '--color-hover': '#434c5e', // nord 2
      '--color-selected': '#4c566a', // nord 3
      '--color-scrollbar': '#b48ead' // nord 15, aurora purple
    }
  },
  {
    id: 'gruvbox-material-dark',
    name: 'Gruvbox Material dark',
    scheme: 'dark',
    tokens: {
      '--color-background': '#282828', // bg 0
      '--color-surface': '#32302f', // bg 1
      '--color-text': '#d4be98', // fg 0
      '--color-text-muted': '#a89984', // grey 2
      '--color-accent': '#7daea3', // blue
      '--color-border': '#504945', // bg 4
      '--color-hover': '#3c3836', // bg 2
      '--color-selected': '#504945', // bg 4
      '--color-scrollbar': '#665c54' // bg 5
    }
  },
  {
    id: 'gruvbox-material-light',
    name: 'Gruvbox Material light',
    scheme: 'light',
    tokens: {
      '--color-background': '#fbf1c7', // bg 0
      '--color-surface': '#f4e8be', // bg 1
      '--color-text': '#654735', // fg 0
      '--color-text-muted': '#7c6f64', // grey 2
      '--color-accent': '#45707a', // blue
      '--color-border': '#d9c8a4', // bg 4
      '--color-hover': '#eee0b7', // bg 2
      '--color-selected': '#e5d5ad', // bg 3
      '--color-scrollbar': '#c9b99a' // bg 5
    }
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    scheme: 'dark',
    tokens: {
      '--color-background': '#1a1b26', // background
      '--color-surface': '#16161e', // background dark
      '--color-text': '#c0caf5', // foreground
      '--color-text-muted': '#9aa5ce', // foreground dark
      '--color-accent': '#7aa2f7', // blue
      '--color-border': '#3b4261', // terminal black
      '--color-hover': '#292e42', // background highlight
      '--color-selected': '#33467c', // selection
      '--color-scrollbar': '#414868'
    }
  },
  {
    id: 'tokyo-night-storm',
    name: 'Tokyo Night Storm',
    scheme: 'dark',
    tokens: {
      '--color-background': '#24283b', // background
      '--color-surface': '#1f2335', // background dark
      '--color-text': '#c0caf5', // foreground
      '--color-text-muted': '#9aa5ce', // foreground dark
      '--color-accent': '#7aa2f7', // blue
      '--color-border': '#3b4261', // terminal black
      '--color-hover': '#292e42', // background highlight
      '--color-selected': '#2e3c64', // selection
      '--color-scrollbar': '#414868'
    }
  },
  {
    id: 'tokyo-night-light',
    name: 'Tokyo Night Light',
    scheme: 'light',
    tokens: {
      '--color-background': '#e1e2e7', // background
      '--color-surface': '#d0d5e3', // background dark
      '--color-text': '#343b58', // foreground dark
      '--color-text-muted': '#6172b0', // comment
      '--color-accent': '#2e7de9', // blue
      '--color-border': '#b4b5b9', // terminal black
      '--color-hover': '#c4c8da', // background highlight
      '--color-selected': '#b7c1e3', // selection
      '--color-scrollbar': '#a8aecb'
    }
  }
])
