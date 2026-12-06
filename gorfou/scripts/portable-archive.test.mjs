/**
 * Tests of portable-archive.mjs on a made-up project: the archive's name and content, the flavors,
 * and the errors. The archive is read back by a small zip reader written here, which checks the
 * central directory and each file's CRC. Run with `pnpm test:scripts`. Exports nothing.
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { afterEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { crc32, inflateRawSync } from 'node:zlib'

import { archiveName, portableEntries, zipArchive } from './portable-archive.mjs'

const SCRIPT = fileURLToPath(new URL('./portable-archive.mjs', import.meta.url))
const EXE = 'MZ made-up executable'

const directories = []
afterEach(() => {
  for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/**
 * Reads a zip archive through its central directory.
 *
 * @param {Buffer} zip - the archive.
 * @returns {Record<string, string>} each file's text by its path.
 * @throws {assert.AssertionError} when a signature, a size or a CRC is wrong.
 * @example
 * readZip(zipArchive([{ path: 'a.txt', data: Buffer.from('hi') }])) // { 'a.txt': 'hi' }
 */
function readZip(zip) {
  const end = zip.length - 22
  assert.equal(zip.readUInt32LE(end), 0x06054b50)
  const count = zip.readUInt16LE(end + 10)
  let at = zip.readUInt32LE(end + 16)
  const files = {}
  for (let i = 0; i < count; i += 1) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50)
    const crc = zip.readUInt32LE(at + 16)
    const size = zip.readUInt32LE(at + 20)
    const length = zip.readUInt32LE(at + 24)
    const nameLength = zip.readUInt16LE(at + 28)
    const local = zip.readUInt32LE(at + 42)
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength)
    assert.equal(zip.readUInt32LE(local), 0x04034b50)
    const dataAt = local + 30 + zip.readUInt16LE(local + 26)
    const data = inflateRawSync(zip.subarray(dataAt, dataAt + size))
    assert.equal(data.length, length)
    assert.equal(crc32(data), crc)
    files[name] = data.toString('utf8')
    at += 46 + nameLength
  }
  return files
}

/**
 * Makes a project with its identity, configuration, version, license and built executable.
 *
 * @param {object} [options] - what differs from a complete project.
 * @param {boolean} [options.executable] - whether the built executable exists.
 * @returns {string} the project's root.
 * @throws {Error} when the files cannot be written.
 * @example
 * const root = project()
 */
function project({ executable = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'portable-archive-'))
  directories.push(root)
  writeFileSync(join(root, 'app.identity.json'), '{ "packageName": "my-app", "appFolder": "app" }')
  writeFileSync(join(root, 'package.json'), '{ "version": "1.2.3" }')
  writeFileSync(join(root, 'LICENSE.md'), 'The license')
  mkdirSync(join(root, 'app/backend'), { recursive: true })
  writeFileSync(
    join(root, 'app/backend/tauri.app.conf.json'),
    '{ "productName": "My App", "mainBinaryName": "my-app" }'
  )
  writeFileSync(
    join(root, 'app/backend/tauri.local.conf.json'),
    '{ "productName": "My App - Local Build" }'
  )
  if (executable) {
    mkdirSync(join(root, 'target/release'), { recursive: true })
    writeFileSync(join(root, 'target/release/my-app.exe'), EXE)
  }
  return root
}

/**
 * Runs the script on a project.
 *
 * @param {string} root - the project.
 * @param {string[]} [extra] - more arguments.
 * @returns {{status: number, stderr: string, folder: string}} the run's result and the folder the
 * archive goes to.
 * @example
 * run(project()).status // 0
 */
function run(root, extra = []) {
  const folder = join(root, 'target/release/bundle/portable')
  const result = spawnSync(process.execPath, [SCRIPT, '--root', root, ...extra], {
    encoding: 'utf8'
  })
  return { status: result.status, stderr: result.stderr, folder }
}

test('names the archive like the installers', () => {
  assert.equal(archiveName('My App', '1.2.3'), 'My App_1.2.3_x64-portable.zip')
})

test('lists the executable, the license and the marker in a folder', () => {
  const entries = portableEntries('A_1_x64-portable', {
    executable: '/t/a.exe',
    executableName: 'a.exe',
    license: '/r/LICENSE.md'
  })
  assert.deepEqual(
    entries.map((entry) => entry.path),
    ['A_1_x64-portable/a.exe', 'A_1_x64-portable/LICENSE.md', 'A_1_x64-portable/.portable']
  )
})

test('writes a zip that reads back, with UTF-8 names, and the same bytes twice', () => {
  const files = [
    { path: 'dir/é.txt', data: Buffer.from('accent') },
    { path: 'dir/empty', data: Buffer.alloc(0) },
    { path: 'dir/big', data: Buffer.alloc(100000, 'ab') }
  ]
  const zip = zipArchive(files)
  const read = readZip(zip)
  assert.deepEqual(Object.keys(read), ['dir/é.txt', 'dir/empty', 'dir/big'])
  assert.equal(read['dir/é.txt'], 'accent')
  assert.equal(read['dir/big'].length, 100000)
  assert.deepEqual(zipArchive(files), zip)
})

test('builds the release archive: the executable, the license and the marker, in a folder', () => {
  const root = project()
  const { status, folder } = run(root)
  assert.equal(status, 0)
  assert.deepEqual(readdirSync(folder), ['My App_1.2.3_x64-portable.zip'])
  const files = readZip(readFileSync(join(folder, 'My App_1.2.3_x64-portable.zip')))
  const { ['My App_1.2.3_x64-portable/.portable']: marker, ...rest } = files
  assert.ok(marker)
  assert.deepEqual(rest, {
    'My App_1.2.3_x64-portable/my-app.exe': EXE,
    'My App_1.2.3_x64-portable/LICENSE.md': 'The license'
  })
  assert.match(marker, /portable version/)
})

test('names the local flavor after its overlay', () => {
  const root = project()
  const { status, folder } = run(root, ['--flavor', 'local'])
  assert.equal(status, 0)
  assert.deepEqual(readdirSync(folder), ['My App - Local Build_1.2.3_x64-portable.zip'])
})

test('writes to the output folder given', () => {
  const root = project()
  const output = join(root, 'out')
  assert.equal(run(root, ['--output-dir', output]).status, 0)
  assert.ok(existsSync(join(output, 'My App_1.2.3_x64-portable.zip')))
})

test('fails and writes nothing without the built executable', () => {
  const root = project({ executable: false })
  const { status, stderr, folder } = run(root)
  assert.equal(status, 2)
  assert.match(stderr, /my-app\.exe is missing/)
  assert.equal(existsSync(folder), false)
})

test('fails on an unknown flavor and an unknown argument', () => {
  const root = project()
  assert.match(run(root, ['--flavor', 'dev']).stderr, /unknown flavor "dev"/)
  assert.match(run(root, ['--nope', 'x']).stderr, /unknown or incomplete argument "--nope"/)
})

test("holds the marker the application's backend looks for", () => {
  const rust = readFileSync(
    fileURLToPath(new URL('../backend/plugin/src/commands.rs', import.meta.url)),
    'utf8'
  )
  const [, marker] = /PORTABLE_MARKER: &str = "([^"]+)"/.exec(rust) ?? []
  const entries = portableEntries('F', { executable: 'a', executableName: 'a.exe', license: 'l' })
  assert.ok(entries.some((entry) => entry.path === `F/${marker}`))
})
