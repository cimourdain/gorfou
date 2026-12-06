// @vitest-environment node
/**
 * Tests of the theme's tokens: the default theme's values, that the four tokens are the only ones,
 * that every `var(--...)` the components read is defined, that each token is read, and that no
 * component writes a color of its own. Exports nothing.
 */
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The source of every component of the template's frontend and the application's, by path.
const SOURCES = {
  ...import.meta.glob<string>('./**/*.vue', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../../app/frontend/src/**/*.vue', {
    query: '?raw',
    import: 'default',
    eager: true
  })
}
const THEME = readFileSync(new URL('./theme.css', import.meta.url), 'utf8')
const defined = [...THEME.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1])

describe('the theme tokens', () => {
  it("have the default theme's values, Catppuccin Frappé", () => {
    const value = (name: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(THEME)?.[1]
    expect(value('--color-background')).toBe('#303446')
    expect(value('--color-text')).toBe('#c6d0f5')
    expect(value('--color-accent')).toBe('#8caaee')
    expect(value('--color-border')).toBe('#51576d')
    expect(defined).toEqual([
      '--color-background',
      '--color-text',
      '--color-accent',
      '--color-border'
    ])
  })

  it('are all defined where components read them, and each one is read', () => {
    const read = new Set(
      Object.values(SOURCES).flatMap((source) =>
        [...source.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])
      )
    )
    for (const name of read) expect(defined, name).toContain(name)
    // The theme's own stylesheet reads --color-text and --color-background for the window.
    const readByTheme = new Set([...THEME.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]))
    for (const name of defined) expect(read.has(name) || readByTheme.has(name), name).toBe(true)
  })

  it('leave no color to the components: no hexadecimal, rgb() or hsl() value', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(5)
    for (const [file, source] of Object.entries(SOURCES)) {
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/)
    }
  })
})
