# Application architecture

The app is a [Tauri](https://tauri.app/) 2 application. This page describes what the code does
today. Anything marked **planned** does not exist yet: it is described in the backlog,
[TODO.md](https://github.com/%REPOSITORY%/blob/main/TODO.md), and the reasons behind it
in [DECISIONS.md](https://github.com/%REPOSITORY%/blob/main/DECISIONS.md).

## Frontend and backend

| Side     | Code                                | Runs as                         | Role                                 |
| -------- | ----------------------------------- | ------------------------------- | ------------------------------------ |
| Frontend | `gorfou/frontend/`, `app/frontend/` | Web page in the system webview  | Vue 3 (Composition API), TypeScript  |
| Backend  | `gorfou/backend/`, `app/backend/`   | Native Rust process, with Tauri | Creates the window, answers commands |

`app/` is the [application folder](#application-folder): what is specific to this application.
The template's frontend package and its Tauri project (`gorfou/backend/host/`) start the
application from that folder; the
[README of `gorfou/backend/host/`](https://github.com/%REPOSITORY%/blob/main/gorfou/backend/host/README.md)
explains its files. [Ownership](../gorfou/ownership.md) sums up which files are the
template's and which are the repository's.

The two sides don't share memory. The frontend asks the backend for something through Tauri's
inter-process communication (IPC).

- **Frontend.** `gorfou/frontend/index.html` loads `gorfou/frontend/src/main.ts`, which starts
  the template's frontend package (`@template/frontend`, in `gorfou/frontend/`) with the
  application folder's pages and settings sections (`@application/frontend`, in `app/frontend/`):
  see the [frontend extension point](#frontend-pages-and-settings-sections). Today the only page is
  `home`, which the application fills with its starter screen. Vite, whose root is
  `gorfou/frontend/`, bundles it into the root's `dist/`; in development, Tauri loads it from
  Vite's server on port 1420.
- **Backend.** `gorfou/backend/host/src/main.rs` only calls `run()` of the library `app_lib`
  (`gorfou/backend/host/src/lib.rs`). `run()` registers the opener plugin, the template's plugin
  (`gorfou/backend/plugin/`), the application's plugin (`app/backend/`) and, on desktop, the
  updater plugin, then creates the window with the product name of the running config as its title.
  See the [backend extension point](#backend-plugins).
- **Permissions.** `gorfou/backend/host/capabilities/template.json` grants the main window
  `core:default`, `opener:default` and `template:default` (every command of the template's plugin);
  `template-desktop.json` adds `updater:default` on Linux, macOS and Windows. The application's
  `app/backend/capabilities/default.json` grants `application:default` (every command of the
  application's plugin). See [Capabilities](#capabilities). No content security policy is set (`csp`
  is `null` in `gorfou/backend/host/tauri.conf.json`).
- **Updates.** Desktop builds include `tauri-plugin-updater`, with its JavaScript bindings
  `@tauri-apps/plugin-updater`. No code calls it yet (**planned**, Story ABT). Its public key and
  the update manifest's address are under `plugins.updater` in `app/backend/tauri.app.conf.json`;
  see [Desktop auto-update signing](./dev-workflow.md#desktop-auto-update-signing).
- **Identity.** The app's names, identifier, description, author, license and repository are defined
  in `app.identity.json`. `gorfou/scripts/sync-identity.mjs` copies the values that the package
  and Tauri files must repeat (`package.json`, the root `Cargo.toml` and the application folder's
  `backend/tauri.*.conf.json`), points the README's documentation links at the repository's GitHub
  Pages site, writes the application folder's path into the root `Cargo.toml` and its icons' paths
  into the Tauri files, and generates the
  [release configuration](./dev-workflow.md#release-configuration). `gorfou/frontend/src/appFlavor.ts`
  adds the build flavor's suffix to the display name (see
  [Build flavors](./local-usage.md#build-flavors)).
- **Window title.** The optional `emoji` field of `app.identity.json` goes before the display name
  in the window title only. `gorfou/backend/host/build.rs` passes it to the Rust code, which titles
  the window when it creates it; `appWindowTitle()` of `gorfou/frontend/src/appFlavor.ts` gives the
  same title in TypeScript. See [Window title](../gorfou/tauri.md#window-title).
- **Icons.** `gorfou/tools/icon-generator/` is a command-line crate of its own, with its own
  `Cargo.lock`, outside the repository's Cargo workspace and not part of the app's build. It draws
  the three flavors' SVGs from `app/resources/app-icons.toml`, and `make icons` then writes the
  `app/resources/icons-<flavor>/` files with `tauri icon`. Its modules: `config` (the values file),
  `style` (the CSS parser), `text` (the layout and fitting), `fonts` (the downloaded fonts), `draw`
  (the drawing and encoding), `logger`, and `main.rs` (the arguments). See
  [Application icons](../gorfou/icons.md#application-icons).

## Template folder

`gorfou/` holds the tooling and the code that belong to the template rather than to the
application, the application's start included. A repository created from the template doesn't
edit it: a [template update](../gorfou/updating.md) replaces it. The
[application folder](#application-folder) and the root files belong to the repository: they extend
the template's code through the [extension points](#extension-points). The template
also owns the `.github/workflows/template-*.yml` [workflow files](./dev-workflow.md#workflow-files),
which the repository's own workflows call.

| Path                           | Holds                                                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gorfou/template.json`         | The template's GitHub repository (`repository`) and tag (`version`)                                                                                                                               |
| `gorfou/UPGRADE_NOTES.md`      | What a repository must change by hand when it takes a newer template version                                                                                                                      |
| `gorfou/starter/`              | The files a [new repository](../gorfou/new-repository.md) starts with, at the paths they take from the root                                                                                       |
| `gorfou/checksums.json`        | The checksums of the template's files, only in a repository created from the template                                                                                                             |
| `gorfou/template.mk`           | The [make targets](../gorfou/make.md#make-targets)                                                                                                                                                |
| `gorfou/config/`               | The base [configuration](#configuration) of ESLint, TypeScript, Vite and commitlint, and of [releases](./dev-workflow.md#release-configuration)                                                   |
| `gorfou/vitepress/`            | The base [configuration](#configuration) of the documentation site, its helpers, tests                                                                                                            |
| `gorfou/scripts/`              | The Node scripts of the build, lint and release, with the script and base tests                                                                                                                   |
| `gorfou/tools/icon-generator/` | The [icon generator](../gorfou/icons.md#application-icons)                                                                                                                                        |
| `gorfou/actions/`              | The composite actions of the [workflows](./dev-workflow.md)                                                                                                                                       |
| `gorfou/frontend/`             | The [frontend package](#frontend-pages-and-settings-sections) `@template/frontend`: `index.html`, the entry point `src/main.ts`, the application's start, the template's pages, the build flavors |
| `gorfou/backend/host/`         | The [Tauri project](#tauri-project) that builds the application (crate `app-host`): its start, base configuration and the template's capabilities                                                 |
| `gorfou/backend/plugin/`       | The [Tauri plugin](#backend-plugins) `tauri-plugin-template`: the template's commands and their permissions                                                                                       |
| `gorfou/.gitignore`            | What the template's builds and tools write inside `gorfou/`, ignored whatever the repository's `.gitignore` says                                                                                  |

The scripts and make targets work on the project that holds `gorfou/`: its `app.identity.json`,
application folder, `Cargo.toml` and other files stay at the root, and belong to the repository. The
root `Makefile` only includes `gorfou/template.mk`, followed by the repository's own targets.

### Setup of a new repository

`make template-setup` (see [Creating a repository](../gorfou/new-repository.md))
runs `gorfou/scripts/template-setup.mjs`, dependency-free like the other scripts. It prepares every
file before the first change, and undoes its changes if a step fails. It removes the template's 🐧
from the identity's `emoji`. It deletes
`docs/en/gorfou/` and, in `docs/.vitepress/config.mts`, the lines between each pair of
`// gorfou-section:start` and `// gorfou-section:end` comments: an entry about the Gorfou section
goes between them. The files of
`gorfou/starter/` are copied to the same paths, their `{{NAME}}` placeholders filled from the
identity and `gorfou/template.json`; the documentation's `%APP_NAME%`-like placeholders are kept
for the site's build. A starting version is changed there: README links to the template's
documentation are not allowed in it, since the identity sync points the README's documentation
links at the project's site.

### Template update

`make template-update` (see [Updating from the template](../gorfou/updating.md))
is made of
three dependency-free scripts of `gorfou/scripts/`:

- `template-checksums.mjs` defines what the template owns, and records and checks the checksums.
- `template-update.mjs`, of the version the repository holds, checks the working tree, reads the
  version's files as git objects from a temporary repository (nothing is checked out or run),
  replaces the files, and undoes the changes if a later step fails.
- `template-post-update.mjs`, of the received version, run in a new process: upgrade notes,
  generated files, checksums.

The command line `template-post-update.mjs --root <dir> --from <old> --to <new>` is the contract
between two template versions: keep it, as the scripts of an older version call it. A version must
also keep the files the update requires: `gorfou/template.json`, `gorfou/template.mk` and the
two update scripts. A new generation step goes in `template-post-update.mjs`. The make targets call
the template's scripts directly, since an update doesn't write the repository's `package.json`.

### Configuration

A tool reads its configuration at a fixed place: the repository's file there takes the template's
base. The files, how the repository's settings apply and examples are in
[Configuration](../gorfou/configuration.md).

- **Tests.** `gorfou/scripts/config-base.test.mjs` and `gorfou/vitepress/config.test.ts` check
  that the bases apply and that a repository's value replaces or completes them. The tests in
  `docs/.vitepress/` are the repository's, about its own pages and settings.

The frontend's bases also cover the application folder: `tsconfig.app.json` checks
`*/frontend/src/`, and `vite.ts` runs the tests of the folder that `app.identity.json` names.

The site's base imports `appDisplayName()` from the template's `gorfou/frontend/src/appFlavor.ts`.
The frontend tsconfig base also checks the template's frontend package (`gorfou/frontend/src/`).

## Application folder

What makes the application its own is in one folder at the root, which a template update never
writes. The optional `appFolder` field of `app.identity.json` names it, the `packageName` by
default: here it is `app`. The name is a kebab-case folder name that no other folder of the project
takes (not `src`, `docs`, `build` and the like), which `sync-identity` checks.

| Path                                   | Holds                                                                                                                            |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `app/frontend/`                        | The package `@application/frontend`, which `gorfou/frontend/src/main.ts` imports                                                 |
| `app/frontend/src/`                    | `index.ts` (its exports), `customization.ts`, `commands.ts`, `pages/` and `assets/`                                              |
| `app/backend/`                         | The Tauri plugin `tauri-plugin-application`: the application's commands and its Rust dependencies                                |
| `app/backend/permissions`              | Their permissions: `default.toml` (`application:default`) and the generated ones                                                 |
| `app/backend/capabilities/`            | The application's [capabilities](#capabilities), which grant `application:default` to the main window                            |
| `app/backend/tauri.app.conf.json`      | The application's [Tauri configuration](#tauri-configuration): names, identifier, icons, updater                                 |
| `app/backend/tauri.<flavor>.conf.json` | What the `dev` and `local` flavors change: product name, icons and their own settings                                            |
| `app/resources/`                       | `app-icons.toml`, the flavors' SVGs, and the `icons-<flavor>/` files [`make icons`](../gorfou/icons.md#application-icons) writes |

Today it holds the starter screen (`pages/StarterPage.vue`, with the Vite, Vue and Tauri logos and a
greeting form), the customization that shows it as the `home` page, and the `greet` command the
form calls. The template ships none of them: its `home` page is empty.

**Planned:** the menu structure, the background tasks and the "Gruvbox Light" theme (Story AC), the
List page's data definition and mock data (Story LST) and the About page's information (Story ABT).
Frontend declarations go in `app/frontend/`, Rust code in `app/backend/`, and a file both sides read
in a folder of its own next to them.

The names `@application/frontend` and `tauri-plugin-application` don't follow the folder's, so
renaming it changes no code:

- The root `Cargo.toml` names the folder (the path of its backend crate), and its own Tauri files
  name its icons: `sync-identity` writes both from `app.identity.json`, and its `--check`, run by the
  lint, fails when they differ.
- The template's Tauri project (`build.rs`), the Tauri script (`gorfou/scripts/tauri.mjs`), the
  release scripts, the site's favicon and the make targets read the name from `app.identity.json`.
- `pnpm-workspace.yaml` (`*/frontend`) and `gorfou/config/tsconfig.app.json` match it by pattern.
- Vite's configuration (the unit tests) reads the name from `app.identity.json`.
- `pnpm-lock.yaml` records the folder's path: run `make install` after renaming it.

## Extension points

The template's code runs the application, and the repository's code adds to it, without either
editing the other's files. Each side has one extension point, used by the application folder.

### Frontend: pages and settings sections

`gorfou/frontend/` is a package of the pnpm workspace (`pnpm-workspace.yaml`), named
`@template/frontend`, which the root `package.json` depends on (`workspace:*`), as it does on
`@application/frontend`. Their TypeScript sources are used as they are: Vite and Vitest compile
them with the repository's.

| Module                   | Holds                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `src/entries.ts`         | The page and settings section types, the customization types (menu included), `resolveEntries` and `resolveMenu` |
| `src/templateEntries.ts` | The template's own lists, `templatePages` and `templateSettingsSections`                                         |
| `src/app.ts`             | `createTemplateApp` (creates the Vue application and its router) and `startApp` (also mounts it)                 |
| `src/appEntries.ts`      | `useAppEntries()`, which gives a component the resolved lists                                                    |
| `src/router.ts`          | The routes, one per page of the list (`pagePath`, `pageRoutes`, `createAppRouter`)                               |
| `src/AppSidebar.vue`     | The sidebar, collapsible: an icon and a link to each page, Settings and About at the bottom                      |
| `src/icons.ts`           | The sidebar's icons (`svgIcon` and the template's)                                                               |
| `src/sidebar.ts`         | The sidebar's groups and their items (`createSidebar`, `useSidebar`)                                             |
| `src/TemplateShell.vue`  | The root component: the sidebar beside the page of the current route                                             |
| `src/pages/`             | The template's pages `home`, `list`, `settings` and `about`, empty: the application or their Story fills them    |
| `src/appFlavor.ts`       | The build flavors, its own entry (`@template/frontend/appFlavor`), free of the DOM                               |

The application is built from two lists, its **pages** and its **settings sections**.
`gorfou/frontend/src/main.ts` calls `startApp(customization)`, where
`app/frontend/src/customization.ts` holds the application's changes to each list. How an application adds, hides and replaces entries, with
examples, is in [Pages and settings sections](../gorfou/pages.md).

The tests are `gorfou/frontend/src/*.test.ts` (each case, for both lists) and
`app/frontend/src/customization.test.ts`, which checks that the application's customization applies.

### Backend: plugins

The template's backend code and the application's are two Tauri plugin crates, which the
[Tauri project](#tauri-project) depends on: the template's by path, the application's through the
root `Cargo.toml`. All three are members of the repository's Cargo workspace, with one `Cargo.lock`
and one `target/` folder at the root.

| Crate                      | Folder                   | Plugin name   | Commands today |
| -------------------------- | ------------------------ | ------------- | -------------- |
| `tauri-plugin-template`    | `gorfou/backend/plugin/` | `template`    | `is_portable`  |
| `tauri-plugin-application` | `app/backend/`           | `application` | `greet`        |

(`app` is not used as a plugin name: it is Tauri's own.) Each holds:

- **Its commands**, in `src/commands.rs` (the template's `is_portable`), registered by `init()` in
  `src/lib.rs`.
- **Its permissions.** `build.rs` lists the commands, and generates an `allow-<command>` and a
  `deny-<command>` permission for each in `permissions/autogenerated/`, with the schema in
  `permissions/schemas/` (both committed). `permissions/default.toml` defines `<plugin>:default`,
  which allows every command of the plugin, so that a capability granting it needs no change when
  a command is added.

Each one is wired in two places:

1. `gorfou/backend/host/src/lib.rs` registers it, `.plugin(tauri_plugin_application::init())`, in
   `register()`.
2. A capability grants its default permission to the main window: `template:default` in
   `gorfou/backend/host/capabilities/template.json`, `application:default` in
   `app/backend/capabilities/default.json`.

The frontend calls a plugin command as `plugin:<plugin>|<command>`, which the frontend package of
the same side wraps. Without the permission, Tauri refuses the call
(`application.greet not allowed`).

Third-party plugins, such as the opener and the updater, are direct dependencies of the Tauri
project: Tauri's build reads the permissions of its direct dependencies only. Since that project is
the template's, an application can't add one that the frontend calls (see
[Customizing](../gorfou/customizing.md)).

#### Backend dependencies

The application's Rust dependencies are in `app/backend/Cargo.toml`, the template's in its crates:
see [adding one](../gorfou/backend.md#backend-dependencies).

### Tauri project

`gorfou/backend/host/` is the Tauri project the CLI builds: the crate `app-host`, whose binary the
CLI renames after the package name (`mainBinaryName`). It holds no application value, so that an
application changes nothing in it:

- **Configuration.** Its `tauri.conf.json` has the window, the version (`package.json`'s), the
  frontend build and the bundle, but no name nor identifier. The application folder's
  `backend/tauri.app.conf.json` and, for the `dev` and `local` flavors, `backend/tauri.<flavor>.conf.json`
  are merged over it (see [Tauri configuration](#tauri-configuration)).
- **Capabilities.** Its `capabilities/` are the template's, and `build.rs` adds the application
  folder's `backend/capabilities/` (see [Capabilities](#capabilities)).
- **Workspace.** The root `Cargo.toml` is the repository's Cargo workspace: its members (the
  template's crates, the application's as a path dependency, and the repository's own), the path of
  the application's crate (`[workspace.dependencies]`), the description, authors and license the
  bundles show (`[workspace.package]`) and the release profile. `Cargo.lock` and `target/` are next
  to it.
- **Build output.** Tauri's build writes the capabilities' schemas in `gorfou/backend/host/gen/`,
  which `gorfou/.gitignore` ignores. Everything else goes to the root's `target/`.

#### Tauri configuration

`gorfou/scripts/tauri.mjs` runs the Tauri CLI with the application folder's files as `--config`,
which it merges over `tauri.conf.json` in that order. The make targets, the `package.json` scripts
and the workflows use it. For instance, `make build-system-unpacked` runs:

```sh
node gorfou/scripts/tauri.mjs build --flavor local --no-bundle
# runs: tauri build --config app/backend/tauri.app.conf.json
#                   --config app/backend/tauri.local.conf.json --no-bundle
```

`--flavor` is `release` (the default: `tauri.app.conf.json` alone), `local` or `dev`; the other
arguments go to the CLI, after the application's files, so that a later `--config` wins, as the
release workflow's `--config gorfou/backend/host/tauri.updater.conf.json` does. A bare
`pnpm tauri build` fails on the missing identifier rather than build an application without its
identity. Cargo run on its own (`cargo check`, `cargo test`, an editor's Rust server) gets
`tauri.app.conf.json` from `build.rs`.

`sync-identity` writes the product name, the binary name, the identifier, the update manifest's
address and the icons' paths of these files (paths relative to `gorfou/backend/host/`). What an application
adds to these files, in all flavors or in one, is in
[Tauri settings](../gorfou/tauri.md#tauri-configuration). An overlay must not set `identifier` nor
`mainBinaryName`: a test of the template checks it.

#### Capabilities

A capability grants permissions to windows. The template's are in
`gorfou/backend/host/capabilities/` (`template.json`, `template-desktop.json`), the application's
in `app/backend/capabilities/`; `build.rs` gives Tauri both. For an application's own capability,
see [Capabilities](../gorfou/backend.md#capabilities).

## Tauri commands

A command is a Rust function the frontend can call by name. The template's commands are in its
plugin, the application's in the plugin of the application folder (see [above](#backend-plugins)),
so that the Tauri project doesn't change when one is added. The steps to add one to the application,
with a complete example, are in [Backend commands](../gorfou/backend.md#tauri-commands).

The template's plugin has `is_portable`, which says whether the application runs from the Windows
portable archive (a `.portable` file next to the executable, see
[the portable archive](../gorfou/workflows.md#the-windows-portable-archive)):

```rust
#[tauri::command]
pub fn is_portable() -> bool
```

```ts
invoke<boolean>('plugin:template|is_portable')
```

The application's only command today is `greet`:

```rust
#[tauri::command]
pub fn greet(name: &str) -> String
```

```ts
invoke<string>('plugin:application|greet', { name })
```

Frontend tests run without the Tauri bridge, so they mock `invoke` (see
`app/frontend/src/pages/StarterPage.test.ts`). The Rust tests of `gorfou/backend/host/src/lib.rs` go through
Tauri's IPC on its mock runtime, with the real configuration and capabilities: they send each of
`IPC_EXAMPLES`, checking that the main window gets the reply and that a window no capability names
is refused.

`updates_can_install` tells whether the application can replace itself (see [The About page](../gorfou/about.md)).

The sync's commands (`sync_state`, `sync_settings_set`, `sync_secrets_set`, `sync_test`,
`sync_trust_host`, `sync_now`, `sync_restore`, `sync_discard`, `sync_google_sign_in` and
`sync_google_sign_out`) answer the Settings → Sync page; none returns a secret. The backend tells the
window about every change by the `template-sync-changed` event, which carries what `sync_state` gives
(see [Sync](../gorfou/sync.md)).

The template's plugin also has `list_elements`, which reads the List page's elements from the
database the application opened (see [The List page and its data](../gorfou/list.md)):

```rust
#[tauri::command]
pub fn list_elements<R: Runtime>(app: AppHandle<R>) -> Result<Vec<Element>, String>
```

```ts
invoke<ListElement[]>('plugin:template|list_elements')
```

`AppStorage` (`storage_load`, `storage_save`, `storage_delete`, `collection_get`, `collection_put` and
`collection_remove`) saves the template's named items; see [Saving data](../gorfou/storage.md). The import and export use `collection_replace`, `elements_export`, `elements_import`, `file_write_text` and `file_read_text`, and Tauri's dialog plugin.

The storage components behind it (`gorfou/backend/plugin/src/storage/`) are an interface any
database implements (`Storage`), the template's JSON implementation and one layer, `Database`, that
validates against the application's structure, seeds, stamps dates and records deletions; Story CPP
adds encryption in that layer. The SQLite and PostgreSQL implementations are optional features of
the plugin (`sqlite`, `postgres`), tested by `make tests` (the PostgreSQL ones only when
`GORFOU_TEST_POSTGRES` names a server, which the CI provides); see [Choosing the database](../gorfou/list.md#sqlite-and-postgresql).

## Persisted data

**Today the app persists these files in the data directory** (`theme.json` and `custom-themes.json` hold the theme in use and the custom themes, see [Theme tokens](#theme-tokens)). `presets.json` holds the List presets (each with its state, its `showInSidebar`, optional `sidebarName` and `order`), saved through `AppStorage` (see [Saving data](../gorfou/storage.md)), and `elements.json` the elements of the List
page (the application's own data, in the database its folder chooses: here the template's JSON
implementation), with each element's modification date and the records of deleted elements. It is
filled with the mock elements of `app/data/mocks.json` when empty (their pictures, `app/data/images/`, are embedded by `app/backend/build.rs` and stored as `data:` addresses), and a file that doesn't match the
structure of `app/data/structure.json` is reported, never overwritten. The `GORFOU_DATA_DIR`
environment variable replaces the data directory (the host's tests use it).

`task-schedules.json` (the background tasks' schedules, each with an identifier, a modification date and a recorded deletion) and `logs.json` (the backend's log entries, 20,000 at most; see [Encryption and the data folder](../gorfou/encryption.md)) and `task-history.json` (the past runs and how many days they are kept), `sync-settings.json` (the destination, its server, user and path, the host keys the user confirmed), `sync-secrets.json` (the passwords and the Google access, never sent to the window or exported), `sync-state.json` (the last sync's outcome), `sync-aside.json` (the versions a merge set aside, 200 at most) and `sync-backups.json` (the five last copies of the local data kept before a merge changed it; see [Sync](../gorfou/sync.md)) are saved through `AppStorage` like the presets. `security.json` (the password's marker, when a password is set), `location.json` and `move.json` (where the data lives, see [Encryption and the data folder](../gorfou/encryption.md)) are persisted too, unencrypted.

The following is **planned**:

- Settings, presets and custom themes are plain JSON files in the app's data directory, not a
  database. All build flavors share that directory, since they share the identifier.

  | Data                                      | File                                   | Story |
  | ----------------------------------------- | -------------------------------------- | ----- |
  | Active theme                              | `theme.json` or a general settings key | THM   |
  | Custom themes                             | `custom-themes.json`                   | THM   |
  | Sync settings and state of the last sync  | not named yet                          | SYN   |

- Items that will be synchronized (Story SYN) have a stable identifier, a modification date and a
  record of their deletion; the List's elements already have them.
- A single Rust module, `AppStorage`, plus `EncryptedStorage` over the database, are the only way to
  read and write the persisted data (a test fails on a write elsewhere). Once a user sets the
  optional password, they encrypt that data at rest (AES-256-GCM, with a data key sealed by an
  Argon2id key derived from the password). There is no password recovery. `security.json`, the
  marker holding the salt and the sealed data key (never the password), stays unencrypted. Exported
  files are plain JSON unless the user protects one with a password of its own. See
  [Encryption and the data folder](../gorfou/encryption.md).
- The user can move the data directory to another folder: `location.json` and `move.json` in the
  default folder say where the data lives and what move is pending.

## Code patterns

### Tooling

`make lint` and `make typecheck` run these checks (see [Make targets](./local-usage.md#make-targets)).

**TypeScript and Vue** (`gorfou/config/eslint.mjs`, see [Configuration](#configuration)):

- ESLint covers the JavaScript, TypeScript and Vue files, with the recommended rules of
  typescript-eslint and the Vue 3 recommended rules of `eslint-plugin-vue`. It skips `node_modules`,
  `dist`, `target`, `gorfou/backend/host/gen` and the documentation cache.
- No explicit `any`, no unused variables or expressions, no `{}` type, no `require()` imports, no
  `@ts-ignore`. TypeScript files use `const` or `let`, never `var`.
- Component names have several words (`App` is the exception). A `v-for` has a `key` and is not put
  on the same element as a `v-if`. A component never changes its props, and a computed property has
  no side effect.
- The Vue style rules, such as the order of blocks and attributes, typed props with defaults,
  declared emits and no `v-html`, are warnings: fix them too, although they don't fail the lint.
- `make lint` runs ESLint with `--fix`, so it rewrites files. The CI runs `make lint-check`, which
  fails instead.
- The source tsconfig (`tsconfig.json`) and the documentation one (`docs/tsconfig.json`) are strict
  and reject unused locals and parameters. The latter also checks `gorfou/vitepress/`.

**Formatting** (`.prettierrc.yaml`): single quotes, no semicolons, lines of 100 characters at most,
no trailing commas. ESLint leaves formatting to Prettier, and no `make` target runs Prettier: run
`pnpm exec prettier --write <files>` on what you change. Some files from the initial Tauri scaffold
don't follow this style yet.

**Rust** (`rustfmt.toml`, `rust-toolchain.toml`):

- The toolchain is pinned to Rust 1.100.1, with `rustfmt` and `clippy`.
- These rules apply to the crates of the repository's Cargo workspace: the Tauri project
  (`gorfou/backend/host/`), the template's and the application's plugins
  (`gorfou/backend/plugin/`, `app/backend/`), and to the icon generator's
  (`gorfou/tools/icon-generator/`), a command-line tool of its own, with its own `Cargo.lock`,
  that is not part of the app.
- `rustfmt` formats for edition 2021, with lines of 100 characters at most and Unix line endings.
  `make lint` fails on unformatted code.
- Clippy runs on every target, tests included, with its default lints. Every warning is an error.

**Markdown** (`.markdownlint-cli2.jsonc`): markdownlint's default rules, except those on line length,
a first-line heading and the two table rules MD055 and MD056. `CHANGELOG.md` and generated folders
are skipped.

### Rules for all code

These rules come from
[AGENTS.md](https://github.com/%REPOSITORY%/blob/main/AGENTS.md) and apply to people and
coding agents alike. Parts of the initial scaffold don't meet them yet.

- **Best practices.** Rust follows the API guidelines, handles errors with `Result`, uses no
  `unwrap` or `expect` on failures that can happen at runtime, and is Clippy clean. TypeScript is
  strictly typed, uses no `any`, handles errors and is ESLint clean.
- **File docstrings.** Every code file, tests and scripts included, starts with its purpose, content
  and exports: `//!` in Rust, a `/** ... */` block in TypeScript and JavaScript, the same block at
  the top of `<script>` in a Vue component.
- **Function docstrings.** Every function documents its purpose, arguments, return value, errors and
  at least one example: `///` in Rust, TSDoc with `@param`, `@returns` and `@example` in TypeScript.
- **Logs.** Every step the code performs is logged at a fitting level (`error`, `warn`, `info` for
  what the user did or the app achieved, `debug` and `verbose` for the detail). Never log a
  password, a secret or the content of the user's data. The logger is `tauri-plugin-log`, built by
  `tauri_plugin_template::logging` and registered first by `gorfou/backend/host/src/lib.rs`; the
  frontend's is `createLogger` of `gorfou/frontend/src/logger.ts`. See [Logging](../gorfou/logging.md).
- **Identity.** Read the app's names and identifier from `app.identity.json` or what is generated
  from it. Never type them a second time.
- **Colors.** Components read colors from theme variables only. The variables are **planned** (see
  [Theme tokens](#theme-tokens)).
- **Tests.** Every change is tested: Vitest for the frontend (`app/**/*.test.ts`,
  `gorfou/frontend/**/*.test.ts`) and the documentation
  (`docs/.vitepress/**/*.test.ts`, `gorfou/vitepress/**/*.test.ts`), `cargo test` for the backend
  (the workspace: `gorfou/backend/`, `app/backend/`), and Node's test runner for the scripts, make
  targets and configuration bases (`gorfou/scripts/*.test.mjs`).

## Theme tokens

Components read every color from a CSS custom property, never a literal value: a theme swaps the
values (see [Themes](../gorfou/themes.md)). The properties are defined once, in
`gorfou/frontend/src/theme.css`, which the application's shell imports, with the values of the default
theme, Catppuccin Frappé; the theme in use sets them on the document's root element
(`themeStore.ts`):

| Token                | Used for                                                            | Default   |
| -------------------- | ------------------------------------------------------------------- | --------- |
| `--color-background` | The window's and the pages' background                              | `#303446` |
| `--color-surface`    | What stands out of the background: cards, rows, panels, the sidebar | `#292c3c` |
| `--color-text`       | The text                                                            | `#c6d0f5` |
| `--color-text-muted` | Secondary text: placeholders, hints, disabled controls              | `#a5adce` |
| `--color-accent`     | Links, the current page and what can be acted on                    | `#8caaee` |
| `--color-border`     | The lines between areas and around controls                         | `#51576d` |
| `--color-hover`      | A control or an item under the pointer                              | `#414559` |
| `--color-selected`   | The current item of a list or a navigation                          | `#51576d` |
| `--color-scrollbar`  | The scrollbars' thumb                                               | `#626880` |

A theme gives a value to each token (`THEME_TOKENS` of `gorfou/frontend/src/theme.ts`), with an
identifier, a name and a light or dark scheme (`AppTheme`); the twelve included themes are in
`themes.ts`, one definition each, and a test checks that each gives a color to every token with a
readable text. An application adds themes, tokens (`--app-…`), overrides and style rules in its
folder (`ThemeExtension`, checked at start by `checkExtension`). Every theme is previewed by
`ThemePreview.vue` on mock Home, List and Settings pages. The choice and the custom themes are saved
as `theme.json` and `custom-themes.json`.

A test (`gorfou/frontend/src/theme.test.ts`) checks the default values, that every variable a
component reads is defined and every one defined is read, and that no component writes a color.
