/**
 * The two representations the custom theme editor converts between: a record of token values
 * (Basic mode, one color picker per token) and CSS declarations as text (Advanced mode, one
 * `--token: value;` per line), and the check of each value.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `TOKEN_DESCRIPTIONS`, `serializeDeclarations` and `parseDeclarations`.
 */
import { isTokenValue } from './themeStore'

/** What each of the template's tokens is for, for the editor's reference. */
export const TOKEN_DESCRIPTIONS: Readonly<Record<string, string>> = Object.freeze({
  '--color-background': 'The window and the pages background',
  '--color-surface': 'Cards, rows, panels and the sidebar',
  '--color-text': 'The text',
  '--color-text-muted': 'Secondary text: placeholders, hints and disabled controls',
  '--color-accent': 'Links, the current page and what can be acted on',
  '--color-border': 'The lines between areas and around controls',
  '--color-hover': 'A control or an item under the pointer',
  '--color-selected': 'The current item of a list or a navigation',
  '--color-scrollbar': "The scrollbars' thumb"
})

/**
 * Writes token values as CSS declarations.
 *
 * @param values - the value of each token.
 * @returns one `--token: value;` line per token.
 * @example
 * serializeDeclarations({ '--color-accent': '#8caaee' }) // '--color-accent: #8caaee;'
 */
export function serializeDeclarations(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([name, value]) => `${name}: ${value};`)
    .join('\n')
}

/**
 * Reads CSS declarations into token values, keeping what is valid and reporting what is not.
 *
 * @param text - the declarations, separated by `;` or line breaks.
 * @param known - the tokens that exist.
 * @returns the valid declarations by token, and one message per invalid one: a declaration that
 * isn't `--token: value`, an unknown token, or a value that isn't acceptable for its token.
 * @example
 * parseDeclarations('--color-accent: red;\n--x: 1', ['--color-accent'])
 * // { values: { '--color-accent': 'red' }, errors: ['Unknown token "--x".'] }
 */
export function parseDeclarations(
  text: string,
  known: readonly string[]
): { values: Record<string, string>; errors: string[] } {
  const values: Record<string, string> = {}
  const errors: string[] = []
  for (const declaration of text.split(/;|\n/)) {
    const line = declaration.trim()
    if (line === '') continue
    const colon = line.indexOf(':')
    const name = colon < 0 ? '' : line.slice(0, colon).trim()
    const value = colon < 0 ? '' : line.slice(colon + 1).trim()
    if (!name.startsWith('--') || value === '') {
      errors.push(`"${line}" is not a declaration: write "--token: value;".`)
    } else if (!known.includes(name)) {
      errors.push(`Unknown token "${name}".`)
    } else if (!isTokenValue(name, value)) {
      errors.push(`"${value}" is not a valid value for ${name}.`)
    } else {
      values[name] = value
    }
  }
  return { values, errors }
}
