/**
 * The contract of the About page: what an application tells it about itself. The template's page
 * (`AboutPage.vue`) requires every field, so a missing one fails the type check, and nothing in it
 * names an application. `aboutFromIdentity` fills the contract from `app.identity.json`, so that no
 * value is typed a second time.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports the `AboutInfo` and `AboutIdentity` types, `aboutFromIdentity` and `emojiIcon`.
 */
import { documentationUrl, releasesUrl } from './updates'

/** What the About page requires. */
export interface AboutInfo {
  /** The application's name. */
  name: string
  /** What it is, in a sentence. */
  description: string
  /** The address of its icon (an image URL or a data URL). */
  icon: string
  /** Its repository's path on GitHub, `owner/name`. */
  repository: string
  /** The address of its releases. */
  releasesUrl: string
  /** The address of its documentation. */
  documentationUrl: string
  /** Its author. */
  author: string
  /** Its license, as its SPDX name. */
  license: string
}

/** The fields of `app.identity.json` the contract is made from. */
export interface AboutIdentity {
  name: string
  emoji?: string
  description: string
  author: string
  license: string
  repository: string
}

/**
 * Draws an emoji as an SVG image, for an application that has no icon file.
 *
 * @param emoji - the emoji, possibly empty.
 * @returns a data URL of the image.
 * @example
 * emojiIcon('🐧') // 'data:image/svg+xml,…'
 */
export function emojiIcon(emoji = ''): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="50" font-size="80" text-anchor="middle" dominant-baseline="central">${emoji}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/**
 * Makes the contract from the identity.
 *
 * @param identity - the content of `app.identity.json`.
 * @param icon - the address of the application's icon; the identity's emoji when none.
 * @returns every field of the contract.
 * @example
 * aboutFromIdentity(identity, iconUrl)
 */
export function aboutFromIdentity(identity: AboutIdentity, icon?: string): AboutInfo {
  return {
    name: identity.name,
    description: identity.description,
    icon: icon ?? emojiIcon(identity.emoji),
    repository: identity.repository,
    releasesUrl: releasesUrl(identity.repository),
    documentationUrl: documentationUrl(identity.repository),
    author: identity.author,
    license: identity.license
  }
}
