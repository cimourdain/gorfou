/**
 * Build-time placeholders of the documentation: the pages write `%APP_NAME%`,
 * `%PACKAGE_NAME%`, `%IDENTIFIER%` and `%REPOSITORY%` instead of repeating the values of
 * `app.identity.json`, and they are replaced when VitePress renders a page. The
 * replacement happens on the Markdown source, before it is parsed, so it also
 * works in code blocks, inline code and link addresses. Any other `%...%` (such
 * as Windows' `%LOCALAPPDATA%`) is left as written.
 *
 * Exports `DocsIdentity`, `replaceIdentityPlaceholders` and
 * `identityPlaceholders`, the markdown-it plugin used by `config.ts`.
 */
import type { MarkdownRenderer } from 'vitepress'

/** The fields of `app.identity.json` that the documentation can show. */
export interface DocsIdentity {
  name: string
  packageName: string
  identifier: string
  repository: string
}

/** The identity field behind each placeholder. */
const PLACEHOLDERS: Record<string, keyof DocsIdentity> = {
  '%APP_NAME%': 'name',
  '%PACKAGE_NAME%': 'packageName',
  '%IDENTIFIER%': 'identifier',
  '%REPOSITORY%': 'repository'
}

const PLACEHOLDER_PATTERN = new RegExp(Object.keys(PLACEHOLDERS).join('|'), 'g')

/**
 * Replaces every identity placeholder of a text.
 *
 * @param text - the text, for instance a page's Markdown source.
 * @param identity - the values to put in place of the placeholders.
 * @returns the text with the values, inserted literally.
 * @example
 * replaceIdentityPlaceholders('./%PACKAGE_NAME%', identity) // './gorfou'
 */
export function replaceIdentityPlaceholders(text: string, identity: DocsIdentity): string {
  // A callback, so that a `$` in a value is not read as a replacement pattern.
  return text.replace(PLACEHOLDER_PATTERN, (placeholder) => identity[PLACEHOLDERS[placeholder]])
}

/**
 * markdown-it plugin replacing the identity placeholders of every rendered page.
 *
 * @param md - VitePress's Markdown renderer.
 * @param identity - the values to put in place of the placeholders.
 * @returns nothing: it adds a core rule to `md`.
 * @example
 * defineConfig({ markdown: { config: (md) => identityPlaceholders(md, identity) } })
 */
export function identityPlaceholders(md: MarkdownRenderer, identity: DocsIdentity): void {
  console.debug('[docs] Enabling the identity placeholders')
  md.core.ruler.after('normalize', 'identity-placeholders', (state) => {
    state.src = replaceIdentityPlaceholders(state.src, identity)
  })
}
