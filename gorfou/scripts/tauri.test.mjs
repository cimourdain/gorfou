/**
 * Tests of the arguments tauri.mjs gives the Tauri CLI: the flavor's configuration files, in order.
 * Run with `pnpm test:scripts`. Exports nothing.
 */
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { tauriArguments } from './tauri.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

test('gives the flavor, the application folder and the overlay, in that order', () => {
  assert.deepEqual(tauriArguments('app', ['dev', '--flavor', 'dev']), [
    'dev',
    '--config',
    'gorfou/backend/host/tauri.flavor-dev.conf.json',
    '--config',
    'app/backend/tauri.app.conf.json',
    '--config',
    'app/backend/tauri.dev.conf.json'
  ])
})

test('is the release flavor without one, with no overlay', () => {
  assert.deepEqual(tauriArguments('app', ['build', '--no-bundle']), [
    'build',
    '--config',
    'gorfou/backend/host/tauri.flavor-release.conf.json',
    '--config',
    'app/backend/tauri.app.conf.json',
    '--no-bundle'
  ])
})

test('refuses an unknown flavor and a missing command', () => {
  assert.throws(() => tauriArguments('app', ['build', '--flavor', 'prod']), /unknown flavor "prod"/)
  assert.throws(() => tauriArguments('app', ['--flavor', 'dev']), /usage/)
})

test("each flavor's file exists and names the flavor for the logger", () => {
  for (const flavor of ['release', 'local', 'dev']) {
    const file = `gorfou/backend/host/tauri.flavor-${flavor}.conf.json`
    assert.ok(existsSync(`${ROOT}${file}`), file)
    const config = JSON.parse(readFileSync(`${ROOT}${file}`, 'utf8'))
    assert.deepEqual(config.plugins, { template: { flavor } })
  }
})
