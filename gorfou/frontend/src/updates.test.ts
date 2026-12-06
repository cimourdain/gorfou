/**
 * Tests of the release helpers: version comparison, the filtering of the GitHub releases, their
 * fetching and the addresses derived from a repository. Exports nothing.
 */
import { describe, expect, it, vi } from 'vitest'
import { compareVersions, documentationUrl, fetchReleases, newerReleases, releasesUrl } from './updates'
import { aboutFromIdentity, emojiIcon } from './about'

describe('compareVersions', () => {
  it('compares numbers, not text, and ignores a leading v', () => {
    expect(compareVersions('1.10.0', '1.9.2')).toBeGreaterThan(0)
    expect(compareVersions('v2.0.0', '2.0.0')).toBe(0)
    expect(compareVersions('1.2', '1.2.1')).toBeLessThan(0)
  })

  it('ranks a pre-release below its version', () => {
    expect(compareVersions('2.0.0-beta.1', '2.0.0')).toBeLessThan(0)
    expect(compareVersions('2.0.0', '2.0.0-rc.1')).toBeGreaterThan(0)
    expect(compareVersions('2.0.0-beta.2', '2.0.0-beta.1')).toBeGreaterThan(0)
  })
})

describe('newerReleases', () => {
  const release = (tag: string, extra: object = {}) => ({
    tag_name: tag,
    body: `Notes of ${tag}`,
    html_url: `https://example.org/${tag}`,
    published_at: '2026-12-01T10:00:00Z',
    ...extra
  })

  it('keeps the published releases newer than the running version, newest first', () => {
    const found = newerReleases(
      [
        release('v1.0.0'),
        release('v1.2.0'),
        release('v1.1.0'),
        release('v1.3.0', { draft: true }),
        release('v1.4.0-beta.1', { prerelease: true }),
        { body: 'no tag' }
      ],
      '1.0.0'
    )
    expect(found.map((r) => r.version)).toEqual(['1.2.0', '1.1.0'])
    expect(found[0]).toEqual({
      version: '1.2.0',
      notes: 'Notes of v1.2.0',
      url: 'https://example.org/v1.2.0',
      date: '2026-12-01T10:00:00Z'
    })
  })

  it('answers nothing for an answer that is not a list', () => {
    expect(newerReleases({ message: 'Not Found' }, '1.0.0')).toEqual([])
  })
})

describe('fetchReleases', () => {
  it('reads the repository, and fails on an error status', async () => {
    const ok = vi.fn<typeof fetch>(async () => ({ ok: true, json: async () => [{ tag_name: 'v2.0.0' }] }) as Response)
    expect((await fetchReleases('o/n', '1.0.0', ok)).map((r) => r.version)).toEqual(['2.0.0'])
    expect(String(ok.mock.calls[0][0])).toBe('https://api.github.com/repos/o/n/releases?per_page=100')
    const down = vi.fn<typeof fetch>(async () => ({ ok: false, status: 403 }) as Response)
    await expect(fetchReleases('o/n', '1.0.0', down)).rejects.toThrow('403')
  })
})

describe('addresses and the contract', () => {
  it('derive from the repository', () => {
    expect(releasesUrl('ada/notes')).toBe('https://github.com/ada/notes/releases')
    expect(documentationUrl('ada/notes')).toBe('https://ada.github.io/notes/')
  })

  it('fills every field of the contract from an identity, with the emoji as the default icon', () => {
    const info = aboutFromIdentity({
      name: 'Notes',
      emoji: '📝',
      description: 'Takes notes.',
      author: 'Ada',
      license: 'MIT',
      repository: 'ada/notes'
    })
    expect(info).toMatchObject({
      name: 'Notes',
      description: 'Takes notes.',
      author: 'Ada',
      license: 'MIT',
      repository: 'ada/notes',
      releasesUrl: 'https://github.com/ada/notes/releases',
      documentationUrl: 'https://ada.github.io/notes/'
    })
    expect(info.icon).toBe(emojiIcon('📝'))
    expect(aboutFromIdentity({ ...info, emoji: '', repository: 'a/b' }, 'icon.svg').icon).toBe('icon.svg')
  })
})
