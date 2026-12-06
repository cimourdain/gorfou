/**
 * Runs the Tauri CLI on the template's Tauri project (gorfou/backend/host/) with the application
 * folder's configuration: its `backend/tauri.app.conf.json` (names, identifier, icons, updater) and,
 * for the dev and local flavors, the flavor's overlay `backend/tauri.<flavor>.conf.json`. The
 * application folder is `appFolder` of app.identity.json, the package name by default.
 *
 *   node gorfou/scripts/tauri.mjs dev --flavor dev
 *   node gorfou/scripts/tauri.mjs build --flavor local --no-bundle
 *   node gorfou/scripts/tauri.mjs build --flavor release --config gorfou/backend/host/tauri.updater.conf.json
 *
 * Every argument after the command and `--flavor` is given to the Tauri CLI, after the application
 * folder's `--config` files, so that a later `--config` wins. `--flavor` defaults to `release`.
 * Without these files the Tauri project has no identifier: a bare `tauri dev` or `tauri build`
 * fails, rather than building an application without its identity.
 *
 * Dependency-free; the Tauri CLI is the repository's (`pnpm exec tauri`). Exits with the CLI's code,
 * 2 on a bad argument or identity. Run as a command. Exports `tauriArguments`.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FLAVORS = ['release', 'local', 'dev']

/**
 * Builds the Tauri CLI's arguments for a command and a flavor.
 *
 * @param {string} appFolder - the application folder, relative to the repository's root.
 * @param {string[]} args - this script's arguments: the command, an optional `--flavor <name>` and
 * the CLI's own arguments.
 * @returns {string[]} the arguments to give to `tauri`.
 * @throws {Error} when the command is missing or the flavor unknown.
 * @example
 * tauriArguments('app', ['dev', '--flavor', 'dev'])
 * // ['dev', '--config', 'gorfou/backend/host/tauri.flavor-dev.conf.json',
 * //  '--config', 'app/backend/tauri.app.conf.json', '--config', 'app/backend/tauri.dev.conf.json']
 */
export function tauriArguments(appFolder, args) {
  const [command, ...rest] = args
  if (!command || command.startsWith('-')) {
    throw new Error('usage: tauri.mjs <command> [--flavor release|local|dev] [tauri arguments]')
  }
  let flavor = 'release'
  const forwarded = []
  for (let i = 0; i < rest.length; i += 1) {
    if (rest[i] === '--flavor') flavor = rest[(i += 1)]
    else forwarded.push(rest[i])
  }
  if (!FLAVORS.includes(flavor)) {
    throw new Error(`unknown flavor ${JSON.stringify(flavor)}: expected ${FLAVORS.join(', ')}`)
  }
  // Forward slashes: the Tauri CLI resolves them on every system.
  // The flavor's configuration, read by the template's logger, is the template's: always given.
  const configs = [
    `gorfou/backend/host/tauri.flavor-${flavor}.conf.json`,
    `${appFolder}/backend/tauri.app.conf.json`
  ]
  if (flavor !== 'release') configs.push(`${appFolder}/backend/tauri.${flavor}.conf.json`)
  return [command, ...configs.flatMap((file) => ['--config', file]), ...forwarded]
}

/**
 * Reads the application folder from app.identity.json.
 *
 * @param {string} root - the repository's root.
 * @returns {string} "appFolder", or the package name when there is none.
 * @throws {Error} when the file can't be read or names no folder.
 * @example
 * readAppFolder('/path/to/project') // 'app'
 */
function readAppFolder(root) {
  const identity = JSON.parse(readFileSync(join(root, 'app.identity.json'), 'utf8'))
  const folder = identity.appFolder ?? identity.packageName
  if (typeof folder !== 'string' || folder === '') {
    throw new Error('app.identity.json names no appFolder nor packageName')
  }
  return folder
}

/**
 * Runs the Tauri CLI from the repository's root.
 *
 * @param {string[]} args - this script's arguments.
 * @returns {number} the CLI's exit code.
 * @throws {Error} on a bad argument, identity or missing configuration.
 * @example
 * main(['build', '--flavor', 'local', '--no-bundle']) // 0
 */
function main(args) {
  // The project holds this script in gorfou/scripts/.
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  const appFolder = readAppFolder(root)
  const tauriArgs = tauriArguments(appFolder, args)
  for (let i = 0; i < tauriArgs.length; i += 1) {
    if (tauriArgs[i] === '--config' && !existsSync(join(root, tauriArgs[i + 1]))) {
      throw new Error(`${tauriArgs[i + 1]} is missing`)
    }
  }
  console.log(`Running: tauri ${tauriArgs.join(' ')}`)
  const result = spawnSync('pnpm', ['exec', 'tauri', ...tauriArgs], {
    cwd: root,
    stdio: 'inherit',
    // pnpm is a .cmd script on Windows, which only a shell runs.
    shell: process.platform === 'win32'
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

// Run only as a command, not when imported.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    console.error(`tauri: ${error.message}`)
    process.exitCode = 2
  }
}
