/**
 * Builds the Windows portable archive: a .zip to unpack and run, with no installation. Tauri has no
 * portable bundle of its own, so the archive is made from the built executable.
 *
 *   node gorfou/scripts/portable-archive.mjs [--flavor release|local] [--root <dir>]
 *     [--target-dir <dir>] [--output-dir <dir>]
 *   --flavor       the build the executable comes from (default: release)
 *   --root         the project holding app.identity.json, package.json and the license (default:
 *                  this repository)
 *   --target-dir   Cargo's target folder (default: $CARGO_TARGET_DIR, else <root>/target)
 *   --output-dir   where the archive is written (default: <target-dir>/release/bundle/portable)
 *
 * The archive is `<product name>_<version>_x64-portable.zip`, named like the installers. It holds
 * one folder of the same name, with the executable (named by `mainBinaryName` of the application
 * folder's Tauri configuration), the license and the `.portable` marker, which tells the application
 * it is portable (it then offers to see a release instead of installing an update). The product name is the flavor's: its overlay's
 * `productName` when it has one, else the application's. Run it after `tauri build` on Windows.
 *
 * Dependency-free on purpose: it runs in the release workflow without any install, and writes the
 * zip itself (Node's zlib), so that its tests run on every system.
 * Exit codes: 0 written, 2 error (nothing written). Exports `archiveName`, `portableEntries` and
 * `zipArchive`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { crc32, deflateRawSync } from 'node:zlib'

const FLAVORS = ['release', 'local']

// The marker the application looks for next to its executable (PORTABLE_MARKER of
// gorfou/backend/plugin/src/commands.rs): it tells the portable form from an installed one.
const PORTABLE_MARKER = '.portable'
const MARKER_TEXT =
  'This file marks the portable version: delete it and the application behaves as installed.\n'

/**
 * Names the archive.
 *
 * @param {string} productName - the flavor's product name, such as `Gorfou`.
 * @param {string} version - the version, such as `2.0.0`.
 * @returns {string} the archive's file name.
 * @example
 * archiveName('Gorfou', '2.0.0') // 'Gorfou_2.0.0_x64-portable.zip'
 */
export function archiveName(productName, version) {
  return `${productName}_${version}_x64-portable.zip`
}

/**
 * Lists what the archive holds, as paths inside the archive and the file to read for each.
 *
 * @param {string} folder - the archive's top folder, such as `Gorfou_2.0.0_x64-portable`.
 * @param {{executable: string, executableName: string, license: string}} files - the built
 * executable's path and file name, and the license's path.
 * @returns {({path: string, source: string} | {path: string, data: Buffer})[]} the entries, in the
 * order they are written: files to read (`source`) and the marker's content (`data`).
 * @example
 * portableEntries('App_1.0.0_x64-portable', { executable: 'target/release/app.exe',
 *   executableName: 'app.exe', license: 'LICENSE.md' })
 * // [{ path: 'App_1.0.0_x64-portable/app.exe', source: 'target/release/app.exe' }, ...]
 */
export function portableEntries(folder, { executable, executableName, license }) {
  return [
    { path: `${folder}/${executableName}`, source: executable },
    { path: `${folder}/LICENSE.md`, source: license },
    { path: `${folder}/${PORTABLE_MARKER}`, data: Buffer.from(MARKER_TEXT) }
  ]
}

/**
 * Writes a zip archive: deflated files, UTF-8 names and a fixed date (1980-01-01), so that the same
 * files always give the same bytes.
 *
 * @param {{path: string, data: Buffer}[]} files - the files, with their path inside the archive.
 * @returns {Buffer} the archive.
 * @throws {RangeError} when a file or the archive passes 4 GiB (zip64 is not written).
 * @example
 * zipArchive([{ path: 'a/b.txt', data: Buffer.from('hi') }]).subarray(0, 4) // 'PK\x03\x04'
 */
export function zipArchive(files) {
  const DOS_DATE = 0x0021 // 1980-01-01
  const parts = []
  const directory = []
  let offset = 0
  for (const { path, data } of files) {
    const name = Buffer.from(path, 'utf8')
    const deflated = deflateRawSync(data)
    const crc = crc32(data)
    if (data.length >= 2 ** 32 || offset >= 2 ** 32) throw new RangeError('archive too large')

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(0x0800, 6) // flags: UTF-8 names
    local.writeUInt16LE(8, 8) // method: deflate
    local.writeUInt16LE(0, 10) // time
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(deflated.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    parts.push(local, name, deflated)

    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4) // version made by
    local.copy(entry, 6, 4, 30) // version needed to name length, as in the local header
    entry.writeUInt32LE(offset, 42)
    directory.push(entry, name)
    offset += local.length + name.length + deflated.length
  }
  const central = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(central.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, central, end])
}

/**
 * Reads a JSON file.
 *
 * @param {string} file - the file's path.
 * @returns {any} the parsed content.
 * @throws {Error} when the file is missing or is not JSON, naming the file.
 * @example
 * readJson('package.json').version // '2.0.0'
 */
function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`cannot read ${file}: ${error.message}`, { cause: error })
  }
}

/**
 * Reads the command line.
 *
 * @param {string[]} args - the arguments after the script's name.
 * @returns {{flavor: string, root: string, targetDir?: string, outputDir?: string}} the options.
 * @throws {Error} on an unknown argument, a missing value or an unknown flavor.
 * @example
 * parseArgs(['--flavor', 'local']).flavor // 'local'
 */
function parseArgs(args) {
  // The project holds this script in gorfou/scripts/.
  const options = {
    flavor: 'release',
    root: resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  }
  const names = {
    '--flavor': 'flavor',
    '--root': 'root',
    '--target-dir': 'targetDir',
    '--output-dir': 'outputDir'
  }
  for (let i = 0; i < args.length; i += 2) {
    const name = names[args[i]]
    if (!name || args[i + 1] === undefined) {
      throw new Error(`unknown or incomplete argument ${JSON.stringify(args[i])}`)
    }
    options[name] = args[i + 1]
  }
  if (!FLAVORS.includes(options.flavor)) {
    throw new Error(
      `unknown flavor ${JSON.stringify(options.flavor)}: expected ${FLAVORS.join(', ')}`
    )
  }
  return options
}

/**
 * Builds the archive of the project.
 *
 * @param {string[]} args - the arguments after the script's name.
 * @returns {string} the written archive's path.
 * @throws {Error} on a bad argument, an unreadable configuration or a missing executable or
 * license; nothing is written then.
 * @example
 * main(['--flavor', 'local']) // 'target/release/bundle/portable/Gorfou - Local Build_2.0.0_x64-portable.zip'
 */
function main(args) {
  const { flavor, root, targetDir, outputDir } = parseArgs(args)
  console.log(`Building the ${flavor} portable archive of ${root}`)
  const identity = readJson(join(root, 'app.identity.json'))
  const appFolder = identity.appFolder || identity.packageName
  const app = readJson(join(root, appFolder, 'backend', 'tauri.app.conf.json'))
  const overlay =
    flavor === 'release'
      ? {}
      : readJson(join(root, appFolder, 'backend', `tauri.${flavor}.conf.json`))
  const productName = overlay.productName || app.productName
  const binary = app.mainBinaryName || identity.packageName
  const { version } = readJson(join(root, 'package.json'))
  if (!productName || !binary || !version) {
    throw new Error('the product name, the binary name and the version are all required')
  }

  const target = resolve(targetDir || process.env.CARGO_TARGET_DIR || join(root, 'target'))
  const executable = join(target, 'release', `${binary}.exe`)
  const license = join(root, 'LICENSE.md')
  for (const file of [executable, license]) {
    if (!existsSync(file)) throw new Error(`${file} is missing`)
  }

  const name = archiveName(productName, version)
  const entries = portableEntries(name.replace(/\.zip$/, ''), {
    executable,
    executableName: `${binary}.exe`,
    license
  })
  console.log(`Packing ${entries.length} files into ${name}`)
  const archive = zipArchive(
    entries.map(({ path, source, data }) => ({ path, data: data ?? readFileSync(source) }))
  )

  const output = resolve(outputDir || join(target, 'release', 'bundle', 'portable'))
  mkdirSync(output, { recursive: true })
  const written = join(output, name)
  writeFileSync(written, archive)
  console.log(`Wrote ${written}`)
  return written
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2))
  } catch (error) {
    console.error(`portable-archive: ${error.message}`)
    process.exitCode = 2
  }
}
