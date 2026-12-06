/**
 * Regenerates the sample pictures of the example elements in app/data/mocks.json: draws each one
 * with the repository's icon generator (gorfou/tools/icon-generator) as a small PNG and stores it
 * in the element's `images` as a data address, so it loads in the app, the dev server and the tests
 * without any extra file. Elements absent from PICTURES get no `images` at all.
 *
 * Run it with `node app/scripts/generate-mock-images.mjs` after `make icon-fonts`. Exports nothing.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MOCKS = 'app/data/mocks.json'
const MANIFEST = 'gorfou/tools/icon-generator/Cargo.toml'
const SIZE = 192

/** Pictures by element id: an emoji and a tile color each. Elements not listed have no picture. */
const PICTURES = {
  'element-01': [['🌷', '#a6d189']],
  'element-02': [['📰', '#8caaee'], ['🌻', '#e5c890'], ['🐝', '#ef9f76']],
  'element-04': [['📊', '#ca9ee6'], ['📈', '#81c8be']],
  'element-05': [['🎨', '#f4b8e4']],
  'element-06': [['🏔️', '#85c1dc'], ['🌲', '#a6d189'], ['⛺', '#ef9f76'], ['🔥', '#e78284']],
  'element-08': [['📚', '#babbf1']],
  'element-09': [['🚲', '#99d1db'], ['🛠️', '#e5c890'], ['🌆', '#ca9ee6']],
  'element-11': [['🎵', '#f2d5cf'], ['🎸', '#e78284']],
  'element-12': [['🍞', '#e5c890']]
}

const dir = mkdtempSync(join(tmpdir(), 'mock-images-'))
try {
  const mocks = JSON.parse(readFileSync(MOCKS, 'utf8'))
  for (const element of mocks) {
    delete element.values.images
    const pictures = PICTURES[element.id] ?? []
    if (pictures.length === 0) continue
    element.values.images = pictures.map(([text, color], index) => {
      const file = join(dir, `${element.id}-${index}.png`)
      console.info(`Drawing ${element.id} picture ${index + 1}`)
      execFileSync(
        'cargo',
        ['run', '--release', '--quiet', '--manifest-path', MANIFEST, '--', '--output', file,
          '--size', String(SIZE), '--text', text, '--background-style', `color: ${color}; border-radius: 0`,
          '--image-style', `color: ${color}; border-radius: 0`],
        { stdio: ['ignore', 'inherit', 'inherit'] }
      )
      return `data:image/png;base64,${readFileSync(file).toString('base64')}`
    })
  }
  writeFileSync(MOCKS, `${JSON.stringify(mocks, null, 2)}\n`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
