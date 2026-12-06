/**
 * What a theme is: an identifier, a name, a color scheme and a value for every token of
 * `theme.css`. The template defines the type and the tokens; the application folder declares the
 * themes of its own (Story THM lists them after the template's and applies them).
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `THEME_TOKENS`, the `ThemeToken`, `ThemeScheme` and `AppTheme` types, and
 * `missingTokens`.
 */

/** The tokens every theme gives a value to: the custom properties of `theme.css`. */
export const THEME_TOKENS = [
  '--color-background',
  '--color-text',
  '--color-accent',
  '--color-border'
] as const

/** The name of a token. */
export type ThemeToken = (typeof THEME_TOKENS)[number]

/** Whether a theme is light or dark, which the browser's own controls follow. */
export type ThemeScheme = 'light' | 'dark'

/** A theme. */
export interface AppTheme {
  /** Its stable identifier: lowercase letters, digits and dashes, starting with a letter. */
  id: string
  /** Its name, as the themes' list shows it. */
  name: string
  /** Its color scheme. */
  scheme: ThemeScheme
  /** The color of each token, as a CSS color. */
  tokens: Record<ThemeToken, string>
}

/**
 * Lists the tokens a theme gives no value to.
 *
 * @param theme - the theme to check.
 * @returns the tokens whose value is missing or blank, in the order of `THEME_TOKENS`.
 * @example
 * missingTokens({ ...theme, tokens: { ...theme.tokens, '--color-accent': '' } }) // ['--color-accent']
 */
export function missingTokens(theme: AppTheme): ThemeToken[] {
  console.debug(`[template] Checking the tokens of the theme ${theme.id}`)
  return THEME_TOKENS.filter((token) => !theme.tokens[token]?.trim())
}
