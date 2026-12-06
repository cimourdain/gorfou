/**
 * What the About page needs to know about releases: comparing versions, reading the GitHub Releases
 * of the application's repository and keeping the ones newer than the running version, with the
 * addresses derived from the repository's path (`owner/name`).
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `Release`, `compareVersions`, `newerReleases`, `fetchReleases`, `releasesUrl` and
 * `documentationUrl`.
 */

/** A release of the repository, as the page shows it. */
export interface Release {
  /** Its version, without a leading `v`. */
  version: string
  /** Its notes (the changelog section), in Markdown. */
  notes: string
  /** Its page on GitHub. */
  url: string
  /** When it was published, as an ISO 8601 date, or empty. */
  date: string
}

/**
 * Compares two semantic versions (`1.2.3`, with an optional pre-release after a dash, which ranks
 * below the same version without one).
 *
 * @param a - the first version, a leading `v` allowed.
 * @param b - the second version.
 * @returns a negative number when `a` is older, a positive one when it is newer, 0 when equal.
 * @example
 * compareVersions('1.10.0', '1.9.2') // > 0
 * compareVersions('2.0.0-beta.1', '2.0.0') // < 0
 */
export function compareVersions(a: string, b: string): number {
  const parse = (version: string) => {
    const [core, pre = ''] = version.replace(/^v/, '').split('+')[0].split(/-(.*)/s)
    return { numbers: core.split('.').map((n) => Number.parseInt(n, 10) || 0), pre }
  }
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < Math.max(x.numbers.length, y.numbers.length); i++) {
    const difference = (x.numbers[i] ?? 0) - (y.numbers[i] ?? 0)
    if (difference !== 0) return difference
  }
  if (x.pre === y.pre) return 0
  if (!x.pre) return 1
  if (!y.pre) return -1
  return x.pre < y.pre ? -1 : 1
}

/** The part of the GitHub API's answer this module reads. */
interface GitHubRelease {
  tag_name?: unknown
  body?: unknown
  html_url?: unknown
  published_at?: unknown
  draft?: unknown
  prerelease?: unknown
}

/**
 * Keeps the published releases newer than a version, newest first.
 *
 * @param releases - what the GitHub Releases API returned.
 * @param current - the running version.
 * @returns the drafts, the pre-releases and the older or equal ones left out.
 * @example
 * newerReleases([{ tag_name: 'v1.1.0', html_url: 'https://…' }], '1.0.0') // one release
 */
export function newerReleases(releases: unknown, current: string): Release[] {
  if (!Array.isArray(releases)) return []
  return (releases as GitHubRelease[])
    .filter((r) => typeof r.tag_name === 'string' && !r.draft && !r.prerelease)
    .map((r) => ({
      version: String(r.tag_name).replace(/^v/, ''),
      notes: typeof r.body === 'string' ? r.body : '',
      url: typeof r.html_url === 'string' ? r.html_url : '',
      date: typeof r.published_at === 'string' ? r.published_at : ''
    }))
    .filter((r) => compareVersions(r.version, current) > 0)
    .sort((a, b) => compareVersions(b.version, a.version))
}

/**
 * Reads the releases newer than the running version from GitHub.
 *
 * @param repository - the repository's path, `owner/name`.
 * @param current - the running version.
 * @param fetcher - the `fetch` to use; the browser's by default.
 * @returns the newer releases, newest first.
 * @throws when GitHub can't be reached or answers an error.
 * @example
 * const releases = await fetchReleases('cimourdain/gorfou', '1.0.0')
 */
export async function fetchReleases(
  repository: string,
  current: string,
  fetcher: typeof fetch = fetch
): Promise<Release[]> {
  console.debug('[template] Reading the releases')
  const response = await fetcher(`https://api.github.com/repos/${repository}/releases?per_page=100`, {
    headers: { Accept: 'application/vnd.github+json' }
  })
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
  return newerReleases(await response.json(), current)
}

/**
 * Gives the address of a repository's releases.
 *
 * @param repository - the repository's path, `owner/name`.
 * @returns the releases page on GitHub.
 * @example
 * releasesUrl('cimourdain/gorfou') // 'https://github.com/cimourdain/gorfou/releases'
 */
export function releasesUrl(repository: string): string {
  return `https://github.com/${repository}/releases`
}

/**
 * Gives the address of the documentation site of a repository on GitHub Pages.
 *
 * @param repository - the repository's path, `owner/name`.
 * @returns for instance `https://cimourdain.github.io/gorfou/`.
 * @example
 * documentationUrl('cimourdain/gorfou') // 'https://cimourdain.github.io/gorfou/'
 */
export function documentationUrl(repository: string): string {
  const [owner, name] = repository.split('/')
  return `https://${owner}.github.io/${name}/`
}
