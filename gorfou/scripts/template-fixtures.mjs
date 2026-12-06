/**
 * Temporary git repositories for the tests of the template update and checksums: a template with
 * tagged versions, made of the real scripts and a few small files, and a project created from it.
 * No network. Importing it isolates git, for this process and those it starts, from the machine's
 * and the user's git settings.
 *
 * Exports `IDENTITY`, `temporaryDirectory`, `removeTemporaryDirectories`, `write`, `read`, `git`,
 * `commit`, `scriptSource`, `createTemplate`, `release`, `createProject` and `runScript`.
 */
import { spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const IDENTITY = {
  name: 'My App',
  packageName: 'my-app',
  identifier: 'org.acme.my-app',
  description: 'An application.',
  author: 'Ada Example',
  license: 'MIT',
  repository: 'acme/my-app'
}

const SCRIPTS = [
  'template-update.mjs',
  'template-post-update.mjs',
  'template-checksums.mjs',
  'sync-identity.mjs'
]

const directories = []

/**
 * Makes a temporary directory, removed by removeTemporaryDirectories.
 *
 * @returns {string} its path.
 * @throws {Error} when it cannot be made.
 * @example
 * const root = temporaryDirectory()
 */
export function temporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), 'template-test-'))
  directories.push(directory)
  return directory
}

/**
 * Removes the directories temporaryDirectory made.
 *
 * @returns {void}
 * @example
 * afterEach(removeTemporaryDirectories)
 */
export function removeTemporaryDirectories() {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
}

const settings = join(mkdtempSync(join(tmpdir(), 'template-git-')), 'config')
writeFileSync(settings, '')
process.on('exit', () => rmSync(dirname(settings), { recursive: true, force: true }))
Object.assign(process.env, {
  GIT_CONFIG_GLOBAL: settings,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.com',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.com'
})
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'TEMPLATE_SOURCE']) {
  delete process.env[name]
}

/**
 * Writes files, making their folders.
 *
 * @param {string} root - the directory.
 * @param {Record<string, string | Buffer | null>} files - the content of each path; null deletes it.
 * @returns {void}
 * @throws {Error} when a file cannot be written.
 * @example
 * write(root, { 'a/b.txt': 'b\n', 'c.txt': null })
 */
export function write(root, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(root, path)
    if (content === null) rmSync(file, { recursive: true, force: true })
    else {
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, content)
    }
  }
}

/**
 * Reads a file as text.
 *
 * @param {string} root - the directory.
 * @param {string} path - the file's path from it.
 * @returns {string | null} its text, null when there is none.
 * @throws {Error} when it cannot be read.
 * @example
 * read(root, 'gorfou/template.json')
 */
export const read = (root, path) =>
  existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null

/**
 * Runs git.
 *
 * @param {string} root - the directory it runs in.
 * @param {...string} args - its arguments.
 * @returns {string} its output.
 * @throws {Error} when it fails.
 * @example
 * git(root, 'status', '--porcelain')
 */
export function git(root, ...args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`)
  return result.stdout
}

/**
 * Commits everything.
 *
 * @param {string} root - the repository.
 * @param {string} [message] - the commit's message.
 * @returns {void}
 * @throws {Error} when git fails.
 * @example
 * commit(root, 'chore: change')
 */
export function commit(root, message = 'chore: change') {
  git(root, 'add', '--all')
  git(root, 'commit', '--quiet', '--allow-empty', '--message', message)
}

/**
 * Reads one of the real scripts.
 *
 * @param {string} name - its file name in gorfou/scripts/.
 * @returns {string} its source.
 * @throws {Error} when it cannot be read.
 * @example
 * scriptSource('sync-identity.mjs')
 */
export const scriptSource = (name) =>
  readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8')

/**
 * Commits changes to the template and tags them as a version.
 *
 * @param {string} template - the template's repository.
 * @param {string} version - the tag; template.json records it.
 * @param {Record<string, string | Buffer | null>} [files] - what changes.
 * @returns {void}
 * @throws {Error} when a file or git fails.
 * @example
 * release(template, 'v1.2.0', { 'gorfou/new.txt': 'new\n' })
 */
export function release(template, version, files = {}) {
  write(template, {
    'gorfou/template.json': `{\n  "repository": "acme/template",\n  "version": "${version}"\n}\n`,
    ...files
  })
  commit(template, `chore: release ${version}`)
  git(template, 'tag', '--annotate', '--message', version, version)
}

/**
 * Makes a template repository whose v1.0.0 holds the real scripts, a configuration and a file that
 * later versions can remove, two workflows, and files of its own that no update may bring.
 *
 * @returns {string} the repository's path.
 * @throws {Error} when a file or git fails.
 * @example
 * const template = createTemplate()
 */
export function createTemplate() {
  const template = temporaryDirectory()
  git(template, 'init', '--quiet')
  const scripts = Object.fromEntries(
    SCRIPTS.map((name) => [`gorfou/scripts/${name}`, scriptSource(name)])
  )
  release(template, 'v1.0.0', {
    ...scripts,
    'gorfou/template.mk': scriptSource('../template.mk'),
    'gorfou/.gitignore': scriptSource('../.gitignore'),
    'gorfou/config/release-please.base.json':
      '{ "packages": { ".": { "release-type": "node" } } }\n',
    'gorfou/config/old.json': '{}\n',
    'gorfou/UPGRADE_NOTES.md': '# Upgrade notes\n\n## v1.0.0\n\nThe first version.\n',
    '.github/workflows/template-ci.yml': 'name: Template CI\n',
    '.github/workflows/template-old.yml': 'name: Old\n',
    '.github/workflows/ci.yml': "name: The template's own CI\n",
    'src/main.ts': "// The template's own application\n"
  })
  return template
}

/**
 * Makes a committed project holding the template's files of a version, with its own files and
 * generated files in sync.
 *
 * @param {string} template - the template's repository, at the version to start from.
 * @returns {string} the project's path.
 * @throws {Error} when a file, git or sync-identity fails.
 * @example
 * const project = createProject(createTemplate())
 */
export function createProject(template) {
  const project = temporaryDirectory()
  git(project, 'init', '--quiet')
  cpSync(join(template, 'gorfou'), join(project, 'gorfou'), { recursive: true })
  for (const name of ['template-ci.yml', 'template-old.yml']) {
    write(project, { [`.github/workflows/${name}`]: read(template, `.github/workflows/${name}`) })
  }
  write(project, {
    '.gitignore': 'node_modules/\ntarget/\nlogs/\ntemplate/tools/icon-generator/.fonts/\n',
    '.github/workflows/ci.yml': "name: The project's CI\n",
    'src/main.ts': "// The project's application\n",
    'app.identity.json': `${JSON.stringify(IDENTITY, null, 2)}\n`,
    'package.json': '{\n  "name": "x",\n  "engines": { "node": ">=26.0.0" }\n}\n',
    'rust-toolchain.toml': '[toolchain]\nchannel = "stable"\n',
    Makefile: 'include gorfou/template.mk\n',
    'README.md': '# My App\n',
    'Cargo.toml': '[workspace.package]\nlicense = "x"\n',
    'my-app/backend/tauri.app.conf.json': '{ "plugins": { "updater": {} }, "bundle": {} }\n',
    'my-app/backend/tauri.dev.conf.json': '{ "bundle": {} }\n',
    'my-app/backend/tauri.local.conf.json': '{ "bundle": {} }\n'
  })
  const sync = runScript(project, 'sync-identity.mjs')
  if (sync.status !== 0) throw new Error(sync.output)
  commit(project, 'chore: start the project')
  return project
}

/**
 * Runs a script of a project, as it is in that project.
 *
 * @param {string} project - the project.
 * @param {string} name - the script's file name in gorfou/scripts/.
 * @param {...string} args - its arguments.
 * @returns {{status: number, output: string}} its exit code and what it printed.
 * @example
 * runScript(project, 'template-checksums.mjs').status
 */
export function runScript(project, name, ...args) {
  const result = spawnSync(process.execPath, [join(project, 'gorfou/scripts', name), ...args], {
    cwd: project,
    encoding: 'utf8'
  })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}
