# Upgrade notes

What a repository created from the template must check or change by hand when it takes a newer
version of the template. A template update replaces `gorfou/` and
`.github/workflows/template-*.yml` only: what is listed here concerns the repository's own files and
its GitHub settings.

One section per template version, newest first, titled `## vX.Y.Z`. Changes that no release holds yet
are under `## Unreleased`, which is renamed after the version before its release.
`make template-update` prints the sections between the repository's version and the one it brings.

The template's folder, now `gorfou/`, was `template/` up to v1.1.0. The sections of v1.1.0 and older
keep the paths of the versions they describe: follow them with those paths.

## Unreleased

### The About page and the updates

The template's `about` entry is now a working page, filled from `app.identity.json`: the `description`,
`author`, `license` and `repository` fields of the identity must be set. To give it your icon and
content, copy `app/frontend/src/pages/AboutPage.vue` and replace the entry in `customization.ts`
(`pages: { replace: { about: { component: AboutPage } } }`). The update check reads the GitHub Releases
of `repository` and, where the application can replace itself, the signed manifest of the updater
plugin (see "Desktop auto-update signing" in the workflows page).

### Sync

Settings → Sync comes with `gorfou/`. To offer it, in your plugin (`app/backend`):

- Enable the destinations you want on the template dependency of `app/backend/Cargo.toml`:
  `features = ["sftp", "ftp", "drive"]` (each only builds its own dependencies).
- Declare what you offer: copy `app/backend/src/sync.rs` (a `SyncConfig` with the destinations, the
  package name your build script sets as `APP_PACKAGE_NAME`, and the Google client read from
  `GORFOU_GOOGLE_CLIENT_ID` / `GORFOU_GOOGLE_CLIENT_SECRET` at build time) and the `use_identity`
  function of `app/backend/build.rs` (add `serde_json` to its build dependencies).
- In your setup, after managing the database and before managing the storage:
  `tauri_plugin_template::sync::service::start(app.app_handle(), sync::SYNC, storage.clone())`.
- For the automatic sync, add a task whose `run` is `tauri_plugin_template::sync::service::run_task`
  to your tasks (see `app/backend/src/tasks.rs`); without it, sync is on demand only.
- Without a `start`, the Sync section says the application offers no sync.

### The stored logs

In your plugin's setup (`app/backend/src/lib.rs`), after building the storage, give it to the log
store: `tauri_plugin_template::log_store::bind(storage.clone())`. The Settings' Logs section and the
logger's sink come with `gorfou/`; the logs are saved encrypted when a password is set.

### The background task runner

A task's `run` now receives a `report` function: `fn run(report: &Report) -> Result<(), String>` (with
`use tauri_plugin_template::tasks::Report`), and calls it with each step in words. In your plugin's
setup (`app/backend/src/lib.rs`), after building the storage, start the runner:
`tauri_plugin_template::task_runner::start(app, tasks::TASKS, storage.clone())`. The Settings'
Background Tasks section lists your tasks; the placeholders of `app/backend/src/tasks.rs` are the
template's example, replace them with your own.

### Notifications need the notification plugin

The Settings' Notifications section sends a test notification with Tauri's notification plugin: add
`"@tauri-apps/plugin-notification": "^2"` to the `dependencies` of the root `package.json` (then
`make install`). The Rust side (`tauri-plugin-notification`, the `notification:default` permission in
`gorfou/backend/host/capabilities/template.json`) is in `gorfou/`. On Windows, notifications are only
shown for an installed application.

### Password protection and the data folder's relocation

In your plugin's setup (`app/backend/src/lib.rs`), resolve the data folder with
`tauri_plugin_template::relocation::resolve(&default_dir)`, manage a
`relocation::DataFolder { default, state: Mutex::new(resolved) }`, build the storage with
`AppStorage::new(data_dir).with_external("<your database file, without .json>")` and give
`storage.security()` to your database: `data::open(&data_dir, security)` wraps your `Storage` in
`storage::encrypted::EncryptedStorage::new(Box::new(storage), security)`. `Database::open` now
finishes opening at its first use when the data is locked. `StorageError` and `AppStorageError` gain
a `Locked` variant (match them non-exhaustively). The root `Cargo.toml` gains a
`[profile.dev.package.argon2] opt-level = 3` (and `blake2`) so that the key derivation stays fast in
debug builds. The Settings' General section and the unlock prompt come with `gorfou/`; the
`template:default` permission grants the new commands. Details: the Encryption page.

### Import and export need the dialog plugin

The Settings' Import/Export uses Tauri's dialog plugin: add `"@tauri-apps/plugin-dialog": "^2"` to the
`dependencies` of the root `package.json` (then `make install`). The Rust side (`tauri-plugin-dialog`,
the `dialog:default` permission) is in `gorfou/`. The export format is `formatVersion` 2 and files of
version 1 are still imported.

### The themes have nine tokens and a gallery

The theme tokens grow from four to nine (`--color-surface`, `--color-text-muted`, `--color-hover`,
`--color-selected`, `--color-scrollbar` are new): an application theme (`themes` in
`app/frontend/src/themes.ts`) must give a value to each, `missingTokens(theme)` lists what is missing.
Pass the application's themes and its `themeExtension` (optional tokens, overrides and style rules,
see the Themes page) in the customization (`themes`, `themeExtension`): `app/frontend/src/index.ts`'s
`themes` export is no longer read.

### The presets have a place in the sidebar

Each preset saved in `presets.json` gains `showInSidebar`, `sidebarName` and `order`: a preset saved before is shown, unnamed, in its file position. Nothing to change by hand; a repository that replaced the `presets` settings section keeps its own component.

### The Settings page has sections

The template now lists eight settings sections (`general`, `presets`, `themes`, `import-export`,
`sync`, `notifications`, `background-tasks`, `logs`), each a nested route of `/settings` with the
Settings shell's sub-navigation. A repository that replaced the `settings` page's component keeps its
layout (the nested routes then show nowhere unless its component has a `<RouterView />`); one that
added a settings section with an identifier the template now uses must rename it. `createAppRouter`
takes the sections as its second argument, before the history.

### The List presets

In your plugin's setup (`app/backend/src/lib.rs`), after opening the database, manage the template's
storage: `app.manage(tauri_plugin_template::app_storage::AppStorage::new(data_dir))`. The presets
are saved in `presets.json` of the data folder.

### The template has a List page and its storage

Add the application's data to your application folder: `data/structure.json` (the structure) and
`data/mocks.json` (the mock elements), as `app/data/` does, and a `list` definition in your
customization (`app/frontend/src/list.ts`). In `app/backend/`, add `serde_json = "1"` to
`[dependencies]`, copy `src/data.rs` and `pub mod data;` of `src/lib.rs`, and open the database in
your plugin's setup (`app.manage(Mutex::new(data::open(&dir)?))`). In `gorfou/backend/host`'s tests, nothing to do: they set `GORFOU_DATA_DIR`, which replaces the data
folder. Without a `list` definition, the List page stays empty.

Mock pictures: put the PNGs in `data/images/`, name them in the mocks (`images/<file>.png`), add
`base64 = "0.22"` to `[dependencies]` and copy the `embed_images` function of `app/backend/build.rs`
(plus the `IMAGES` and `resolve_images` parts of `src/data.rs`): the build embeds them and seeding
turns them into `data:` addresses.

### The application's backend depends on the template's plugin

For the declaration of background tasks, add to `[dependencies]` in your application folder's
`backend/Cargo.toml`:
`tauri-plugin-template = { path = "../../gorfou/backend/plugin" }`. Declare your tasks as `TASKS` in
a `tasks` module and check them in the setup of your plugin, as `app/backend/src/tasks.rs` does.

### The template has routes

Add Vue Router to your root `package.json`, in `dependencies`: `"vue-router": "^4"`, then run
`pnpm install`. The template now has the pages `home`, `list`, `settings` and `about`, each with a
route: a customization that hides `home` to show an added page must hide the three others too, and
a test that mounts the application waits for the router (`await router.isReady()`).

### The template has a logger

Add the frontend side of the logger to your root `package.json`, in `dependencies`:
`"@tauri-apps/plugin-log": "^2"`, then run `pnpm install`. Without it the frontend doesn't build.
The backend's `tauri-plugin-log` is in the template's own `Cargo.toml` files.

### Gorfou needs Node 26

Set `"engines": { "node": ">=26.0.0" }` in your `package.json`: the Makefile and the CI read the
Node version from it, so they stay on 24 until you do. Then install it, with `nvm install 26`, and
run `pnpm install` again.

### The template's documentation has a Gorfou section

Its published page `contributing/template.html` is split into pages under `gorfou/`, such as
`gorfou/ownership.html` and `gorfou/updating.html`. The usage examples of its other contributing
pages moved there too, such as `gorfou/make.html`, `gorfou/icons.html` and
`gorfou/workflows.html`. If pages of yours, such as the starting
`docs/en/contributing/template.md`, link to it, point them to the new pages.

### The template is renamed Gorfou

The template's repository is now `cimourdain/gorfou`, formerly `cimourdain/app-template`, and its
folder `gorfou/`, formerly `template/`. Your application's name, identifier and repository don't
change.

**The update command of v1.1.0 can't bring this version**, which has no `template/` folder:
`make template-update` exits with code 2, saying the version
`can't be brought by this command, it has no template/template.json, ...`, and changes nothing. The
end of that message, about versions older than the template updates, doesn't apply here. Move to
this version by hand, once; the later updates use `make template-update` again.

Run these from the root of your repository, with your work committed, in a POSIX shell (Git Bash on
Windows). Replace `vX.Y.Z` with the version you take.

1. **Check that you edited no template file**, as its edits would be lost. This must succeed:

   ```sh
   node template/scripts/template-checksums.mjs
   ```

2. **Download the version** next to your repository, in a folder that doesn't exist yet:

   ```sh
   git clone --depth 1 --branch vX.Y.Z https://github.com/cimourdain/gorfou ../gorfou-vX.Y.Z
   ```

3. **Replace the template's files.** `rm` removes what git ignores in `template/`, such as
   `node_modules` and build output:

   ```sh
   git rm -r -q template '.github/workflows/template-*.yml'
   rm -rf template
   git -C ../gorfou-vX.Y.Z archive vX.Y.Z gorfou ':(glob).github/workflows/template-*.yml' | tar -x
   ```

4. **Replace the paths in your own files**, then review them with `git diff`: a folder of your own
   named `template` must keep its name.

   ```sh
   git grep -z -lIE '(^|[^@A-Za-z0-9_-])template/' -- . ':!CHANGELOG.md' ':!gorfou' \
     ':!.github/workflows/template-*.yml' |
     xargs -0 perl -pi -e 's#(?<![\@A-Za-z0-9_-])template/#gorfou/#g'
   ```

   Files that git doesn't track are not searched: change theirs yourself.

5. **Regenerate** the generated files and record the template's checksums. This also prints these
   notes:

   ```sh
   node gorfou/scripts/template-post-update.mjs --root . --from v1.1.0 --to vX.Y.Z
   ```

6. **Check**, then follow the two points below, review and commit:

   ```sh
   make install
   make typecheck
   make tests
   make lint-check
   git add -A
   git commit -m "chore(template): update to vX.Y.Z"
   ```

   Then delete `../gorfou-vX.Y.Z`.

Also:

- **Replace the links** to the former documentation site, which GitHub doesn't redirect: in your
  files (`README.md`, `AGENTS.md`, `DECISIONS.md`, `docs/en/`), replace
  `cimourdain.github.io/app-template/` with `cimourdain.github.io/gorfou/`, and
  `github.com/cimourdain/app-template` with `github.com/cimourdain/gorfou`.
  `git grep cimourdain` lists them.
- **A `TEMPLATE_SOURCE` or git remote of yours** that names the former address: use the new one.

## v1.1.0

### The application's start is the template's, its resources the application folder's

`src/` and `index.html` are now in `template/frontend/`, and `src-tauri/` is
`template/backend/host/`, the template's Tauri project; the template's plugin moved from
`template/backend/` to `template/backend/plugin/`. An update brings these, and replaces them from
then on: what was yours in `src-tauri/` moves to the application folder (`<folder>` below, the
`appFolder` of `app.identity.json`, the package name by default) or to the root.

The sections below describe earlier changes of the same version, in the former layout: follow them
first, then this one. Before updating, note what you changed in `src/`, `index.html` and `src-tauri/` (`git diff` against
the template version you started from). Then, after the update:

1. **Remove** `src/`, `index.html` and `src-tauri/`, its `gen/` and `target/` included. Move your
   own code from `src/` into `<folder>/frontend/` (through its customization) and from
   `src-tauri/src/` into `<folder>/backend/`: the template's files start the application and can't
   be edited.
2. **Create the root `Cargo.toml`**, the repository's Cargo workspace, from the template
   repository's, and move `src-tauri/Cargo.lock` to `Cargo.lock`. Move `[profile.release]` from
   `src-tauri/Cargo.toml` to it. Its `[workspace.dependencies]` gives the path of your
   application's crate, `tauri-plugin-application = { path = "<folder>/backend" }`, and
   `[workspace.package]` the description, authors and license (sync-identity writes them). Move the
   Rust dependencies you had added to `src-tauri/Cargo.toml` to `<folder>/backend/Cargo.toml`, and
   any crate of your own to `members`.
3. **Move the Tauri configuration** to `<folder>/backend/`: `tauri.dev.conf.json` and
   `tauri.local.conf.json` as they are, and a new `tauri.app.conf.json` holding what was yours in
   `src-tauri/tauri.conf.json`: `productName`, `identifier`, `plugins.updater` (your public key
   included) and `bundle.icon`, plus any other setting you had changed, such as the window. Copy the
   template repository's `app/backend/tauri.app.conf.json` to start from it.
4. **Move the capabilities** to `<folder>/backend/capabilities/`, without what the template's now
   grant (`core:default`, `opener:default`, `template:default` and the desktop `updater:default`, in
   `template/backend/host/capabilities/`). Keep `application:default`, and give each capability an
   identifier other than `template` and `template-desktop`.
5. **Move `resources/`** to `<folder>/resources/`, and `src-tauri/icons-<flavor>/` to
   `<folder>/resources/icons-<flavor>/`.
6. **Regenerate:** `node template/scripts/sync-identity.mjs` (it writes the new files' names,
   binary name, identifier, icon paths and the workspace's fields), then `make install`,
   `make typecheck` (it updates `Cargo.lock`: the Tauri project's crate is now `app-host`),
   `make icons`, which changes no icon, and `make tests` and `make lint-check`.
7. **Your own files that named the old paths:** a `tsconfig.json` with its own `include` lists
   `template/frontend/src/` instead of `src/`; the `package.json` scripts `tauri:dev`,
   `tauri:build:local` and `tauri:build` call `node template/scripts/tauri.mjs` (see the template
   repository's); a `.gitignore` entry for `src-tauri/gen/` is no longer needed; a workflow job of
   yours reads the build output in the root's `target/` instead of `src-tauri/target/`.
8. A **`CARGO_PACKAGES += my-crate`** line of your `Makefile` no longer does anything: the Rust
   checks cover the whole workspace, so list the crate in `members` of the root `Cargo.toml`.

A third-party Tauri plugin you had added to `src-tauri/` and that the frontend calls can't move:
Tauri's build reads the permissions of the Tauri project's direct dependencies only. Ask for it in
the template. One used only from Rust can be a dependency of `<folder>/backend/`, which registers
it in its `init()`.

### The application's own code is in the application folder

What makes the application its own is in one folder, which a template update never writes. The
folder is named by the new optional `appFolder` field of `app.identity.json`, the `packageName` by
default. The template no longer ships the starter screen, its logos or the `greet` command: its
`home` page is empty, and `greet` is gone from `@template/frontend` and from the template's plugin
(`plugin:template|greet` is refused).

To follow, in your repository:

1. **Create the folder** with `frontend/` (the package `@application/frontend`) and `backend/` (the
   plugin crate `tauri-plugin-application`). Copy the template repository's `app/` folder to start
   from its content, the starter screen included, under your folder's name.
2. **Move your customization** from `src/customization.ts` (and its test) into
   `<folder>/frontend/src/`, exported by `index.ts`. In `src/main.ts`, import it from
   `@application/frontend`.
3. **Declare the package:** add `"@application/frontend": "workspace:*"` to the dependencies of
   `package.json`, and replace `template/frontend` by `'*/frontend'` in `pnpm-workspace.yaml`. Then
   run `make install`.
4. **Wire the plugin:** add `tauri-plugin-application = { path = "../<folder>/backend" }` to
   `src-tauri/Cargo.toml`, register `.plugin(tauri_plugin_application::init())` in
   `src-tauri/src/lib.rs`, and grant `application:default` in
   `src-tauri/capabilities/default.json`. Keep `template:default`.
5. **Move your own commands** into the folder's plugin if you wish; a command left in `src-tauri/`
   keeps working. Remove the tests of `src-tauri/src/lib.rs` that call `plugin:template|greet`.
6. **A `tsconfig.json` with its own `include`** replaces the template's list: add
   `<folder>/frontend/src/**/*.ts` and `**/*.vue` to it.

The package name must not be a reserved folder name, such as `docs` or `build`: set `appFolder`
then, before updating.

### The template is updated by a command

`make template-update VERSION=vX.Y.Z` replaces `template/` and `.github/workflows/template-*.yml`.

- **Don't edit those files.** Once `template/checksums.json` exists (the first update records it),
  `make lint` and `make lint-check` fail on an edited, removed or added template file. Commit that
  file.
- **A workflow of your own** must not be named `template-*.yml`: an update would delete it.

### The workflows are split between the template and the repository

The jobs moved to `template-ci.yml`, `template-conventional-commits.yml`, `template-docs.yml` and
`template-release.yml`. `ci.yml`, `conventional-commits.yml`, `docs.yml` and `release.yml` are now
the repository's, and only call them.

- **Replace the four callers** with the template's, then add your own jobs to them again. A job you
  had added or changed in one of these files is not carried over by itself.
- **Check names changed:** each is now prefixed by the calling job's name. Update the required status
  checks of your branch protection rules or rulesets, or pull requests will wait for checks that no
  longer run.

  | Before                        | After                                             |
  | ----------------------------- | ------------------------------------------------- |
  | `lint`, `typecheck`, `test`   | `ci / lint`, `ci / typecheck`, `ci / test`        |
  | `build-linux` and the others  | `ci / build-linux` and the others                 |
  | `commitlint`                  | `conventional-commits / commitlint`               |
  | `release-please`, `build-...` | `release / release-please`, `release / build-...` |
  | `build-docs`, `deploy-docs`   | `docs / build-docs`, `docs / deploy-docs`         |

- **Permissions** are granted by the calling job: `release.yml` grants `contents`, `issues` and
  `pull-requests` write; `docs.yml` grants `contents: read`, `pages: write` and `id-token: write`;
  the two others `contents: read`.
- **Secrets:** `release.yml` passes `TAURI_SIGNING_PRIVATE_KEY` and
  `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` by name. The secrets themselves don't change.
