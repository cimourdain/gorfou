/**
 * What a theme is: an identifier, a name, a color scheme and a value for every token of
 * `theme.css`; and how an application extends the template's themes with tokens, overrides and
 * style rules of its own (`ThemeExtension`). The template's included themes are in `themes.ts`, the
 * themes store that applies and saves them in `themeStore.ts`.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `THEME_TOKENS`, the `ThemeToken`, `ThemeScheme`, `AppTheme`, `AppTokenDefinition` and
 * `ThemeExtension` types, `missingTokens`, `ThemeExtensionError`, `checkExtension` and
 * `resolveTokens`.
 */

/** The tokens every theme gives a value to: the custom properties of `theme.css`. */
export const THEME_TOKENS = [
  '--color-background',
  '--color-surface',
  '--color-text',
  '--color-text-muted',
  '--color-accent',
  '--color-border',
  '--color-hover',
  '--color-selected',
  '--color-scrollbar'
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
  /**
   * The value of each token, as a CSS color. An application's own tokens (`ThemeExtension`) may be
   * given too; one left out takes its fallback.
   */
  tokens: Record<ThemeToken, string> & Record<string, string>
}

/** A token an application adds to the template's. */
export interface AppTokenDefinition {
  /** Its custom property, which starts with `--app-`. */
  name: string
  /** What it is for, as the theme editor shows it. */
  label: string
  /** The template's token whose value it takes in a theme that gives it none. */
  fallback: ThemeToken
  /** Its value in each theme, by theme identifier. */
  values?: Record<string, string>
}

/**
 * What an application adds to the template's themes, so that its own pages and components look right
 * in whichever theme the user picks.
 */
export interface ThemeExtension {
  /** Tokens of its own. */
  tokens?: readonly AppTokenDefinition[]
  /** By theme identifier, template tokens whose value the theme changes. */
  overrides?: Record<string, Partial<Record<ThemeToken, string>>>
  /** CSS rules, which use the tokens, added to the page. */
  styles?: string
}

/** A mistake in a theme extension, which says what to fix. */
export class ThemeExtensionError extends Error {
  /**
   * Creates the error.
   *
   * @param message - what is wrong and what to fix.
   * @example
   * throw new ThemeExtensionError('Unknown theme "x" in "overrides".')
   */
  constructor(message: string) {
    super(message)
    this.name = 'ThemeExtensionError'
  }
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

/**
 * Checks an application's theme extension.
 *
 * @param extension - what the application declares.
 * @param themeIds - the identifiers of the themes that exist.
 * @throws {ThemeExtensionError} when a token's name doesn't start with `--app-`, is used twice or
 * shadows a template token, when a fallback isn't a template token, or when a value or an override
 * names an unknown theme or token.
 * @example
 * checkExtension({ tokens: [{ name: '--app-glow', label: 'Glow', fallback: '--color-accent' }] }, ['a'])
 */
export function checkExtension(extension: ThemeExtension, themeIds: readonly string[]): void {
  const names = new Set<string>()
  for (const token of extension.tokens ?? []) {
    if (!/^--app-[a-z0-9-]+$/.test(token.name)) {
      throw new ThemeExtensionError(
        `The token "${token.name}" is not valid: an application token starts with "--app-" and holds lowercase letters, digits and dashes.`
      )
    }
    if (names.has(token.name)) {
      throw new ThemeExtensionError(`The token "${token.name}" is declared twice.`)
    }
    names.add(token.name)
    if (!THEME_TOKENS.includes(token.fallback)) {
      throw new ThemeExtensionError(
        `The fallback "${token.fallback}" of "${token.name}" is not one of the template's tokens: ${THEME_TOKENS.join(', ')}.`
      )
    }
    for (const id of Object.keys(token.values ?? {})) {
      if (!themeIds.includes(id)) {
        throw new ThemeExtensionError(
          `The token "${token.name}" has a value for the unknown theme "${id}": the themes are ${themeIds.join(', ')}.`
        )
      }
    }
  }
  for (const [id, overrides] of Object.entries(extension.overrides ?? {})) {
    if (!themeIds.includes(id)) {
      throw new ThemeExtensionError(
        `The overrides name the unknown theme "${id}": the themes are ${themeIds.join(', ')}.`
      )
    }
    for (const name of Object.keys(overrides)) {
      if (!THEME_TOKENS.includes(name as ThemeToken)) {
        throw new ThemeExtensionError(
          `The overrides of "${id}" name the unknown token "${name}": the template's tokens are ${THEME_TOKENS.join(', ')}.`
        )
      }
    }
  }
}

/**
 * Gives a theme's value for every token, the template's and the application's.
 *
 * @param theme - the theme.
 * @param extension - what the application adds; nothing when missing.
 * @returns the template tokens (the application's override for the theme, else the theme's own
 * value), then each application token: the value the theme
 * gives it, else the value declared for the theme, else the fallback token's value.
 * @example
 * resolveTokens(theme, extension)['--app-glow']
 */
export function resolveTokens(
  theme: AppTheme,
  extension: ThemeExtension = {}
): Record<string, string> {
  const resolved: Record<string, string> = {}
  for (const token of THEME_TOKENS) {
    // The application's override of the theme wins over the theme's own value.
    resolved[token] = extension.overrides?.[theme.id]?.[token] || theme.tokens[token] || ''
  }
  for (const app of extension.tokens ?? []) {
    resolved[app.name] =
      theme.tokens[app.name] || app.values?.[theme.id] || resolved[app.fallback] || ''
  }
  return resolved
}
