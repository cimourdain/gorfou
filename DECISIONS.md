# Decisions

Records the decisions taken for Gorfou, organised by topic. Each topic holds only its
**current** decision: a decision that replaces an earlier one replaces it here too (the history is
in the git log). Open questions and decisions still to review are in [TODO.md](./TODO.md)
(section 1).

**Rule:** every time a decision answers a question of [TODO.md](./TODO.md), or comes from a direct
user request, it is added to the section of its topic (and removed from the questions of
`TODO.md`). A decision that changes an earlier one rewrites it instead of being added next to it.

## 1. Product scope and platform

- **Name** (2026-12-05): the template is named Gorfou: package `gorfou`, identifier
  `com.example.gorfou`, repository `cimourdain/gorfou` (Story GR). The owner renames the repository
  on GitHub by hand. The template's folder is `gorfou/`, formerly `template/` (task GR-06); the
  word "template" stays where it means the concept (workflows, make targets, plugin and file
  names). The update command of 1.1.0 can't bring a version with `gorfou/`: it refuses and changes
  nothing, so a repository on 1.1.0 moves by hand, once (upgrade notes). Links to the
  documentation site, which GitHub doesn't redirect, are also changed by hand.
- **Purpose** (2026-12-05): this repository is a **template**, not a product. It is meant to be
  used (via GitHub's "Use this template", or a plain clone) as the starting point of a new desktop
  (and mobile) application, already wired with a Tauri + Vue stack, a generic CRUD-like "List"
  page, a Settings section, an About page, local development tooling, a documentation site and a
  release pipeline. Its own backlog ([TODO.md](./TODO.md)) is the work still needed to deliver that
  starting point — it is not where a project created from the template tracks its own features.
- **Tech stack** (2026-12-05): [Tauri](https://github.com/tauri-apps/tauri) 2.x (Rust backend,
  system webview) instead of Electron; Vue 3 (Composition API) + TypeScript for the frontend,
  bundled with Vite; `pnpm` as the package manager (pinned by `packageManager` in `package.json`,
  as in the inspiration projects); Rust's stable toolchain, `rustfmt` and `clippy` for the backend.
- **Toolchain and naming** (2026-12-05): Node 26 or later (raised from 24 on 2026-12-06) and Rust 1.100.1. The Rust library is
  named `app_lib`, and the window title is taken from `productName` at startup (`index.html`'s title
  from `app.identity.json` at build), so a rename needs no code change.
- **Windows portable archive** (2026-12-06): `<product name>_<version>_x64-portable.zip`, made by
  `gorfou/scripts/portable-archive.mjs` with its own zip writer (Node's zlib, no dependency, so its
  tests run everywhere). It holds one folder with the executable, the license and a `.portable`
  marker: the application is portable when that file is next to its executable (`is_portable`
  command of the template's plugin), and an installer never writes it. Both forms share the data
  folder, which the identifier names.
- **Window emoji** (2026-12-05): `app.identity.json`'s optional `emoji` precedes the display name
  in the window title only. `build.rs` passes it to the Rust code rather than `sync-identity`
  writing a title into the Tauri files, whose window list an application replaces as a whole. The
  rule is thus written twice, in `lib.rs` and `appFlavor.ts`. The setup removes the template's 🐧
  only, keeping an emoji the user already set.
- **Packaging** (2026-12-05): Linux, Windows, macOS and Android, all first priority. iOS (for Apple
  App Store distribution) is tracked as a documented roadmap idea (`docs/en/contributing/
  roadmap.md`, written by Story DCS) rather than a Story yet: it needs an Apple developer account
  and its own signing/distribution setup, which this template can't assume; it would follow the
  same shape as Android (Story AND) once a concrete project needs it.
- **Android minimum version** (2026-12-05): the `minSdk` is Tauri's own documented minimum Android
  API level at the time the Android project is initialized (Story AND), for the widest reach. A
  project built from this template can raise it.
- **Template identity** (2026-12-05): the app's display name, package/binary name and identifier
  are defined in exactly **one** place (a small identity module/config read by every other file
  that needs them — package.json, `tauri.conf.json`, the docs site, the README) so that turning
  this template into a real project is a one-file (plus icons) change. That file is
  `app.identity.json`; `gorfou/scripts/sync-identity.mjs` copies its values (the license
  included) into `package.json`, the application folder's `backend/tauri.*.conf.json` and the root
  `Cargo.toml`, and its `--check` mode fails when they differ.
- **Template updates** (2026-12-05): repositories created from the template get its updates through a
  vendored `gorfou/` folder, which a script replaces with a tagged version and they don't edit.
  The folder holds the tooling: `scripts/`,
  `config/`, `vitepress/`, `tools/icon-generator/`, the composite actions in `actions/`, the make
  targets in `template.mk` (included by the root `Makefile`) and `template.json`, the template's
  repository and release tag.
  `app.identity.json` and the application folder stay the repository's. The template also owns
  `.github/workflows/template-*.yml`, reusable workflows that the repository's own workflows call;
  the release-please configuration is generated from a template base and the repository's
  additions. For the documentation, the template owns only the TypeScript and VitePress
  configuration, with the `defineConfig` argument extracted so a repository can customize it; the
  pages belong to the repository, and link to the template's published documentation for tooling
  and releases.
- **Workflows** (2026-12-05): `ci.yml`, `conventional-commits.yml`, `docs.yml` and `release.yml`
  are the repository's callers of the `template-*.yml` reusable workflows. The commit check is split
  like the others, so that its job gets the template's fixes too. Every caller grants nothing by
  default and gives the calling job the most the called jobs ask for. The CI and documentation
  concurrency groups are the callers'; `release-please`'s stays on its job in the template. The
  signing secrets are passed by name, not with `secrets: inherit`, so the template's jobs receive no
  other secret; a template version needing a new one says so in its upgrade notes,
  `gorfou/UPGRADE_NOTES.md` (one section per version, "Unreleased" until its release).
- **Template update command** (2026-12-05): `make template-update VERSION=vX.Y.Z` reads the tag's
  files as git objects from a temporary bare repository, so nothing is checked out or run before the
  files are replaced; links, submodules and unsafe paths are refused. It needs a clean tracked tree
  and no untracked template file, and undoes its changes when a later step fails. The script of the
  version held replaces the files, then calls the received version's
  `template-post-update.mjs --root --from --to` (upgrade notes, generated files, checksums): this
  command line is the contract between versions. `TEMPLATE_SOURCE` overrides the GitHub repository.
- **Template checksums** (2026-12-05): `gorfou/checksums.json`, SHA-256 per owned file, with LF
  line endings for text files, over the files git tracks or doesn't ignore; the permission files
  Tauri's build regenerates in `gorfou/backend/plugin/permissions/` are left out, and what the
  builds and tools write elsewhere in `gorfou/` (`gorfou/backend/host/gen/`, the icon
  generator's output) is ignored by `gorfou/.gitignore`, the template's own. `make lint` and
  `lint-check` check it when it exists. A first update without it warns instead of refusing, since
  committed edits can't be told apart.
- **Setup of a new repository** (2026-12-05): `make template-setup`, once `app.identity.json` is
  edited. The starting versions are in `gorfou/starter/`, at the paths they take from the root. It
  needs a git working tree with only `app.identity.json` uncommitted, undoes its changes when a step
  fails, and refuses a second run, told by `gorfou/checksums.json`, which it records. The
  application folder takes the package name, whatever `appFolder` said. The guide pages, the site's
  configuration (but for the Gorfou section's entries) and `LICENSE.md` are kept; the updater's public key is reported, never changed,
  since whose it is can't be told. The starting README links to no page of the template's
  documentation, as `sync-identity` would point those links at the project's site.
- **Template documentation** (2026-12-05): creating a repository, ownership, customizing, updating
  and the upgrade notes are in the documentation's Gorfou section, `docs/en/gorfou/`, as are the
  usage examples of what the template exposes, one page per topic, with their screenshots in
  `docs/en/gorfou/images/`. A contributing heading whose content moved there stays, with a link.
  `docs/en/contributing/template.md` keeps what concerns working on the template, such as naming the
  upgrade notes. A repository created from the template gets a short starting version at the
  same path, which links to the template's published one.
- **No Gorfou section in applications** (2026-12-05): the setup deletes `docs/en/gorfou/` and the
  lines of `docs/.vitepress/config.mts` between `// gorfou-section:start` and
  `// gorfou-section:end`, and refuses if the file links to `/gorfou/` elsewhere. Comments rather
  than a starting version of the configuration, which would repeat the Usage and Contributing
  menus, or a menu shown only when the pages exist, which would leave it in the application's file.
  An update brings nothing back, as `docs/` is not the template's. Existing repositories have
  nothing to do, so there is no upgrade note.
- **Naming the upgrade notes** (2026-12-05): the maintainer renames "Unreleased" to the proposed
  version in a pull request of its own before merging the release pull request, as release-please
  can't. An update still prints a non-empty "Unreleased" section, in case it was forgotten.
- **Configuration bases** (2026-12-05): the bases of ESLint, TypeScript, Vite and commitlint are in
  `gorfou/config/`, that of VitePress in `gorfou/vitepress/`; each root file extends or merges
  them with its tool's own means. The documentation's menus and sidebars are in the repository's
  `docs/.vitepress/config.mts`, not in the base, since every entry names a page of `docs/en/`, which
  an update never writes. A repository's `markdown.config` runs after the template's rather than
  replacing it. Tests of the repository's pages stay in `docs/.vitepress/`, those of the helpers
  moved with them.
- **Template pages** (2026-12-05): a repository created from the template can add its own pages and
  settings sections, and hide or replace any of the template's.
- **Template code** (2026-12-05): the frontend's shared code is `gorfou/frontend/`, the pnpm
  workspace package `@template/frontend`, used as TypeScript sources (no build step). `src/main.ts`
  calls its `startApp()` with the application folder's customization: per list (pages, settings sections), `add`
  (appended in order), `hide` and `replace` (the fields of a template entry, which keeps its
  identifier and place), by stable identifier. An unknown identifier, an identifier both hidden and
  replaced, a duplicate or an invalid one throws at start. The backend's shared code is
  `gorfou/backend/plugin/`, the Tauri plugin `tauri-plugin-template` (`template`), a path
  dependency of the Tauri project (no lock of its own); its `template:default` permission allows
  every template command, and the template's capability grants it. Third-party plugins (opener,
  updater) stay direct dependencies of the Tauri project, as Tauri's build reads only direct
  dependencies' permissions. `appFlavor.ts` moved into the package, since the template's VitePress
  base imports it. The make targets check and test the whole Cargo workspace (`--workspace`).
- **Application folder** (2026-12-05): what is specific to an application is in one folder the
  template never writes, `app/` here, named after the application in a repository created from the
  template. It holds the menu structure, the home page content, the background tasks (the template
  provides none) and the application's themes, here "Gruvbox Light".
- **Application folder layout** (2026-12-05): `app.identity.json`'s optional `appFolder` names it,
  the package name by default. It holds `frontend/`, the workspace package `@application/frontend`,
  and `backend/`, the Tauri plugin `tauri-plugin-application` (`application`, since `app` is Tauri's
  own), granted by `application:default`; both names are independent of the folder's. The
  application's commands are in that plugin rather than in the Tauri project's `invoke_handler`, so
  that they and their permissions stay in the folder and adding one changes nothing outside it. The
  folder also holds `resources/` (the icons' values, SVGs and `icons-<flavor>/`), the Tauri
  configuration (`backend/tauri.app.conf.json`, `backend/tauri.<flavor>.conf.json`) and the
  capabilities (`backend/capabilities/`). Only the root `Cargo.toml` and those Tauri files name the
  folder, and `sync-identity` writes them; the workspace, TypeScript, Vite, make, Tauri build and
  script settings match it by pattern or read the identity file. The template's `home` page is
  empty.
- **List and About pages** (2026-12-05): the template provides them, and the application feeds them.
  For the List page, the application folder defines the database structure, the mock data written
  into it, and the searched fields, view, sort criteria, filters and selection actions. The About
  page requires the application's name, description, repository, releases and documentation
  addresses, among others.
- **Template and application folders** (2026-12-05): `src/` and `index.html` are in
  `gorfou/frontend/` (Vite's root, building into the root's `dist/`), `src-tauri/` is
  `gorfou/backend/host/` (crate `app-host`, binary renamed by `mainBinaryName`), the template's
  plugin is `gorfou/backend/plugin/`, and `resources/` is in the application folder (task
  TUP-11). Nothing an application changes or generates is in `gorfou/`:
  - the repository's root `Cargo.toml` is a Cargo workspace (members `gorfou/backend/*`; the
    application's crate joins as a path dependency) holding `[workspace.dependencies]`
    `tauri-plugin-application`, the bundles' description, authors and license
    (`[workspace.package]`, inherited by the Tauri project) and the release profile, with
    `Cargo.lock` and `target/` at the root; the icon generator is a workspace of its own;
  - the Tauri project's `tauri.conf.json` has no identity: `gorfou/scripts/tauri.mjs` passes the
    application folder's `backend/tauri.app.conf.json` and the flavor's overlay as `--config`, and
    `build.rs` merges `tauri.app.conf.json` itself when Cargo runs without the CLI, so a bare
    `tauri build` fails rather than build without identity;
  - `build.rs` copies the template's capabilities and the application folder's into `OUT_DIR`,
    which Tauri reads (`capabilities_path_pattern`);
  - Tauri's `gen/schemas/` output is ignored by `gorfou/.gitignore`.
  Known limit: an application can't add a third-party Tauri plugin that the frontend calls, since
  Tauri's build reads only the Tauri project's direct dependencies' permissions; the template
  brings the plugins it needs.
- **Flavor overlays** (2026-12-05): an application's dev and local overlays may add their own
  settings; they never set `identifier` or `mainBinaryName`.
- **Documentation sections** (2026-12-05): "Gorfou" (using the template, not shown by
  applications built from it), "Usage" (the example application) and "Contributing" (Story DR).
- **Usage of a new repository** (2026-12-05): the Usage pages that describe the example application
  have generic starting versions in `gorfou/starter/`. The Installation page has none: it names the
  application through placeholders only, so it holds for both.
- **Local data format** (2026-12-05): the template's own data (settings, presets, custom themes)
  is stored as **plain JSON files** in the app's data directory. The application chooses the
  database of its own data (JSON files, SQLite, PostgreSQL or another): the template provides the
  components to work with it, an interface that any database implements and the encryption applied
  through it, with JSON, SQLite and PostgreSQL implementations. This repository's example uses JSON, the simplest, which
  also keeps the Android build free of a native database dependency. The import/export format
  (Story IEX) stays JSON either way.
- **List data and storage** (2026-12-06): the list's data structure and mocks are two JSON files in
  `app/data/`, read by the backend (`include_str!`) and the frontend (a JSON import) so they are
  defined once. The `Storage` interface reads and writes a whole snapshot (elements and deletion
  records): simple for every implementation, JSON, SQLite or PostgreSQL, and one layer, `Database`,
  validates, seeds, stamps dates and records deletions, so that Story CPP encrypts there once. A
  consequence of encryption is that the page searches, filters and sorts the elements it has read,
  not in the database. Elements are `{ id, title, values, modified }`. The data folder can be
  replaced by `GORFOU_DATA_DIR`, which the host tests use so they never touch the user's data.
- **Optional databases** (2026-12-06): SQLite (`rusqlite`, bundled) and PostgreSQL (`postgres` with
  rustls over `ring`, TLS required) are cargo features of the template's plugin, off by default.
  The PostgreSQL password is given by the caller at connection and never stored by the template; the
  host must be local for a plain connection. The CI's `test` job runs a disposable PostgreSQL
  service; the TLS handshake against a real TLS server is not covered by a test.
- **Filter states without new colors** (2026-12-06): the tri-state filter values are told apart by a
  ✓ or ✕ mark and a border or strike-through, in the accent and text colors, not by green and red:
  the theme has four tokens and a success/danger pair would be a theme-token change for Story THM
  to take on. The filters travel in the address as JSON (`filters=`).
- **AppStorage and presets** (2026-12-06): `AppStorage` writes named JSON items and collections
  straight to files of the data folder (atomic write, damaged file copied to `.damaged.json` before
  a save), not through LST's `Storage` snapshot interface: that one is the application's database,
  and the template's own small files need no SQL or server. Story CPP adds encryption in its
  `read_item`/`write_item`. A preset's id is the slug of its name, so the same name replaces it. The
  List page's own state is remembered in memory (not in `presets.json`), per the window's session.
- **License** (2026-12-05): MIT, the most permissive common choice for a public template others
  build on. `LICENSE.md` names the template's author as copyright holder; a project generated from
  the template updates it.
- **Documentation language** (2026-12-05): English only, under `docs/en/` (as in both inspiration
  projects) — a multi-language docs structure is a later improvement, not a template requirement.
- **Agent model/effort naming** (2026-12-05): TODO.md's `Agent` line uses capability tiers (small/
  fast, capable, most-capable model; low/medium/high effort) rather than a specific vendor's model
  names, so the convention stays usable whichever coding agent a project ends up using.

## 2. Multi-environment identification

- **Three flavors** (2026-12-05), after Grepo: `dev` (`make run-dev`), `local` (`make build-*`
  locally, and the CI's pull request builds) and `release` (built by the release workflow, what end
  users get). Each has its own window title suffix and
  app icon (`release` has none; `dev` and `local` are visually distinct colors), so a developer
  never confuses a dev/local build with a release, and the data directory is still shared between
  all three. The documentation site mirrors it: its own title and favicon depend on how it was
  built (`docs:dev`, local `docs:build`, CI `docs:build`).

- **Flavor mechanics** (2026-12-05): `gorfou/scripts/tauri.mjs --flavor <flavor>` (behind the
  make targets and the `pnpm tauri:*` scripts) adds the application folder's configuration, then the
  flavor's overlay for `dev` and `local`; a bare `pnpm tauri dev` fails, as the template's
  configuration has no identifier, so developers use `make run-dev`. The binary name is the same in every flavor. The documentation site takes the local
  flavor from `APP_BUILD=local`.
- **Documentation placeholders** (2026-12-05): documentation pages take the app name, package name
  and repository from `app.identity.json` through build-time placeholders. The repository is
  `cimourdain/gorfou`.
- **Log levels** (2026-12-05): the default level is `verbose` in dev, `debug` in a local build and
  `info` in a release. The `LOG_LEVEL` environment variable overrides it at startup (Story LLM).
- **Code documentation and logging** (2026-12-05): every code file and function has a docstring, and
  code logs each step it performs; the rules are in [AGENTS.md](./AGENTS.md), "Code Best Practices".

- **Icon generation** (2026-12-05): the flavor icons are generated by `gorfou/tools/icon-generator/`, a
  standalone Rust crate (own `Cargo.lock`, a Cargo workspace of its own, name independent of the app's), from
  the application folder's `resources/app-icons.toml`: one text shared by the flavors ("🐧"; the utility's own default stays "🚀") and each flavor's
  values; the background color tells them apart: release `#ca9ee6` (light purple, Frappé mauve),
  local `#a6d189` (green), dev `#ef9f76` (peach). `make icons` regenerates the SVGs and the
  `icons-<flavor>/` files, all in the application folder's `resources/`.
- **Icon rendering libraries** (2026-12-05): `resvg`/`usvg` 0.50 (text feature only, no system
  fonts), `skrifa` 0.49, `unicode-segmentation`, `clap` 4.6, `toml` 1.x — all build on Rust
  1.100.1. The utility picks the font per grapheme cluster and draws each font run as its own text
  element, because `usvg`'s own fallback breaks on multi-codepoint emojis.
- **Icon fonts are not carried by the repository** (2026-12-05): Noto Sans Regular/Bold and Noto
  Color Emoji COLRv1 (SIL OFL 1.1, about 5.9 MB) are downloaded by `gorfou/scripts/fetch-icon-fonts.mjs`
  from pinned addresses, checked by SHA-256 and cached in a gitignored folder. Same icons on every
  machine; the first `make icons` or `make tests` needs the network. System fonts were rejected, as
  the icons would differ between machines. Known limitation: `usvg` ignores COLRv1 Porter-Duff
  composite modes, so Noto's flags show a grey shading box.
- **Icon output format** (2026-12-05): the committed sources stay the application folder's `resources/app-icon*.svg`, now
  generated as flattened SVG (text and emojis turned into paths and gradients, no font needed):
  `tauri icon` takes them directly and the documentation favicon keeps inlining them. PNG output
  (`.png` extension, `--size`) exists for other uses.
- **Icon style syntax** (2026-12-05): CSS declarations per layer; image `color`,
  `border-radius`; text background `color`, `border-radius`, `padding`; text `color`,
  `font-weight` (bold by default), `padding` (12.5% by default). The text has no font size: it is
  scaled so that its ink bounds fit the tile minus its padding, and centered on them. Unknown,
  duplicate or invalid declarations fail without writing a file.

- **Icon generation details** (2026-12-05): the utility repairs two losses of `usvg`'s SVG writer
  (duplicate ids, the radial gradient's `fr`) and measures the text's outlines with their clip paths.
  `gorfou/scripts/sort-icns.mjs` sorts the `icon.icns` entries, which `tauri icon` writes in a random order,
  so that regenerating leaves no diff. `tauri icon`'s temporary output stays in the crate's
  gitignored `target/` folder.

## 3. Release and distribution

- **Portable Windows version** (2026-12-05): releases will offer a portable archive next to the
  installers (Story WPB). It keeps its data in the user's data folder, as the installed version, so
  the two share it, and it doesn't update itself.
- **Pull request checks** (2026-12-05): the CI never rewrites files, so it lints with
  `make lint-check` (`make lint` keeps fixing for developers), and it builds the documentation in
  the lint job. Its unpacked builds are `local` flavor, so an artifact is never mistaken for a
  release. Until Story AND wires Android in, its build job is a stub that succeeds and says it
  built nothing.
- **release-please** manages the version and `CHANGELOG.md`, as in both inspiration projects.
  Its GitHub release body is extended with a line linking to the published documentation
  (GitHub Pages) once the release is published, since release-please itself has no notion of that
  link (Story REL).
- **Release configuration** (2026-12-05): `.release/release-please-config.json` is generated by
  `sync-identity` and committed: the template's base, then the identity's package name, then the
  repository's `.release/release-please.app.json`, which wins. Objects merge at any depth; arrays and
  other values are replaced, so that a repository can also drop an entry of a list. The template
  repository's own `release-please.app.json` updates `gorfou/template.json`'s version.
- **Release packages** (2026-12-05): Linux (AppImage, deb, rpm) and Windows (NSIS and MSI
  installers) for x86_64 only, and one universal macOS disk image for Apple Silicon and Intel.
  Nothing is code signed. Linux packages are built on Ubuntu 24.04, pinned, since they need a glibc
  at least as recent as the build system's. Release builds use no cache, trading build time for
  packages that nothing written by another run can alter. Until Story AND wires Android in, its
  release job is a stub that succeeds and says it attached nothing.
- **Documentation publishing** (2026-12-05): GitHub Pages gets the documentation on every push to
  `main` (`docs.yml`), so it doesn't wait for a release; it can be ahead of the latest one. The README links to the published site, with addresses `sync-identity` writes. The base path comes from `app.identity.json`'s
  `repository` and applies only with `DOCS_PAGES=true`, apart from the flavor, so local builds stay
  at `/`. Custom domains are not handled.
- **First release** (2026-12-05): 1.0.0 was published unsigned, without update files; signing is set
  up for a later release.
- **Release recovery** (2026-12-05): release-please reports a release only in the run that creates
  it, so a re-run of its job takes the release from the `v*` tag on the pushed commit.
- **Desktop auto-update** uses `tauri-plugin-updater` with a static JSON update manifest published
  as a release asset (not an update server), signed with a keypair generated by `tauri signer
  generate`; the private key lives only in the CI secret store. Android has no equivalent
  self-update (Google Play — or a sideloaded APK's own update check — handles it instead); the
  About page hides the install-update action on Android and only offers "See the release".
- **Update signing setup** (2026-12-05): the owner of the repository generates the keypair; the
  template commits the placeholder `REPLACE_WITH_TAURI_UPDATER_PUBLIC_KEY`. Only the release
  workflow creates update bundles (`gorfou/backend/host/tauri.updater.conf.json`), and only when the private
  key secret exists and the public key is not the placeholder; otherwise the release succeeds
  without them, so that local builds, pull requests and new projects need no key. The manifest lists
  each package type, so an installation updates with the kind of package it came from; the
  `{os}-{arch}` fallback is the AppImage on Linux and the NSIS installer on Windows.

## 4. Data protection

- **One storage gatekeeper** (2026-12-05): everything the app persists, the template's JSON files
  and the application's database alike, is read and written through the template's storage
  components (Stories LST and CPP), so encryption is applied in exactly one place rather than
  re-implemented per feature or per database. Contents are encrypted before they reach the database,
  so it can't query them: search, filters and sort run in the app.
- **Storage from the first file** (2026-12-05): presets, themes and the other items the template
  saves go through the `AppStorage` component from the start (task LPR-06), in clear until
  encryption is added inside it; the window gets no direct file access.
- **Configuration path relocation** (2026-12-05) follows animonitor's "Data folder" feature: pick
  a new folder, restart to copy the data there, verify the copy, keep the old folder until an
  explicit separate deletion; a folder already holding this app's data is never overwritten.
- **Optional password, no recovery** (2026-12-05): a user may set a password that encrypts every
  `AppStorage` slot at rest (a password-based KDF deriving a key, an authenticated cipher; the
  exact algorithms are Story CPP-03's technical detail, not a product decision) and that the app
  then prompts for on every start. The key is held in memory only for the running session, never
  written to disk. **There is deliberately no recovery mechanism**: losing the password makes the
  encrypted data permanently unrecoverable, which the Settings UI warns about before the password
  is set, not only after. Exported files (Story IEX) are not encrypted by this password: an export is plain, portable JSON
  unless the user chooses to protect it with a password of its own, asked again on import.
- **Encryption scheme** (2026-12-06, CPP-00/03): a random data key (AES-256-GCM) encrypts the content
  and the password only seals that key (Argon2id, parameters stored in the marker `security.json`,
  the sealed key being its own verification). Changing the password rewrites the marker alone, so
  it can't be interrupted into data loss. `AppStorage` seals each item as a whole; `EncryptedStorage`
  seals each database element's title and values under `$enc`, so JSON, SQLite, PostgreSQL and an
  application's own implementation all work and the database can't query contents.
- **What stays readable** (2026-12-06, CPP-00): file and folder names, sizes and dates, the elements'
  identifiers and modification dates, the records of deleted elements, the marker file. The logs are encrypted with the rest (2026-12-06, LOG-00: they are
  an `AppStorage` item).
  Hiding names is not a goal; identifiers and dates are what a merge and the database's keys need.
  The marker is written first when a password is set, and deleted last when it is removed, so an
  interruption leaves everything readable.
- **Relocation** (2026-12-06, CPP-01): a pointer file in the default folder (`location.json`) and a
  pending-move file (`move.json`); the move is performed at the next start, before anything is
  opened. Only local files move. A folder holding data is used as it is.
- **Exports' own password** (2026-12-06, IEX-05): a protected export carries its own salt and cost, so
  the file and the password are enough anywhere; the application's password plays no part.
- **Stored logs** (2026-12-06, LOG-00): the backend logger's records are also kept as entries
  (timestamp, level, target, message) in memory, saved every two seconds in the `logs` item (so
  encrypted with a password; while the data is locked they wait in memory and merge after the
  unlock), 20,000 at most. The window reaches them only through `search_logs` and `clear_logs`.
  The storage's own logs are not stored, or saving would log forever.
- **Sync merge** (2026-12-05): sync is automatic and merges both sides item by item, so every
  synchronized item has a stable identifier, a modification date and a record of its deletion.
- **Sync** (2026-12-05): a Settings page synchronizes the application's configuration and data with a
  remote export file (Story SYN); the first iteration handles SSH (SFTP) or FTP servers and Google
  Drive. The template provides the sync components; the application decides which destinations it
  offers and whether it declares the automatic sync task.
- **Background tasks** (2026-12-05): they run in Rust, so they don't depend on the window; the
  template provides none.
- **Task runner** (2026-12-06, BGT-00): one worker thread runs the queue in request order; the
  runner emits one event carrying the whole state after every change (the window never polls). A
  task reports steps through a `report` function it is given; a panic is a failed run. A schedule is
  once-at-a-date or every N minutes/hours/days/weeks; a missed one runs once at the next start (a
  30-second tick). Schedules are an `AppStorage` collection (identifier, date, recorded deletion for
  the sync) and the history an item with its retention; the runner loads them once the data is
  unlocked. A restart for a data move waits for the running task.
- **Invalid searches** (2026-12-05): an invalid search expression shows no result and is flagged,
  in the List page and the logs alike.
- **Presets' order** (2026-12-06): the sidebar order of the presets is persisted as an `order` number
  in each preset's data (`showInSidebar` and `sidebarName` come with it), not by the position in
  `presets.json`: a collection is a set of items, with no order of its own. A preset saved before
  these fields is shown, unnamed, in its file position.
- **Sync** (2026-12-06, SYN-00): the remote copy is a file in the Import/Export format
  (`formatVersion` 2: `presets`, `customThemes`, `data`), so that it can also be imported by hand;
  fields of a newer minor version are kept as they are when the file is written back. The merge is
  item by item, per kind of data: an addition travels; a change travels; an item changed on both
  sides keeps the **newest change** (the modification date, then the content, so that the choice
  never depends on which side is which) and the other version is **set aside** and can be
  restored; a deletion against a later change keeps the item, a later deletion removes it (and the
  removed version is set aside). Merging twice changes nothing. A modification date more than a day
  in the future is taken for a wrong clock and read as "now"; a deletion record is forgotten after
  90 days. The settings are split as: presets, custom themes and the application's elements are
  synchronized; the theme in use and the task schedules belong to each computer. A destination has
  three operations (test, read, write with the version expected); the write replaces the remote file
  **only once the new one is fully written and only if the remote version is still the one read**,
  otherwise the run fails and changes nothing; a copy of the local data is kept (five at most) before
  a merge changes it. A file from a newer format, from another application or not an export is
  refused. SFTP shows an unknown host key's fingerprint to be confirmed once and refuses a changed
  one before sending anything; FTP is encrypted (FTPS) unless the user chooses plain FTP with a
  warning; Google Drive uses OAuth for installed applications with PKCE, a loopback redirect and only
  the `drive.file` scope, with the application's own client given at build time (the template ships
  none). Credentials (server password, key passphrase, remote file password, Google refresh token)
  are in the `sync-secrets` item: encrypted with the data when the application has a password,
  readable in the data folder otherwise (the page says so); they are never exported, logged or sent
  back to the window, which only learns whether each is set. Sync runs at start (once the data is
  unlocked), on a schedule (every hour by default, changeable in Background Tasks), at exit (at most
  5 seconds, the rest is left for the next start) and on demand, one at a time; a failure that may pass
  (network, a remote changed meanwhile) is retried after 1, 5 then 15 minutes; a failed run is
  announced by a notification once per distinct message. The application declares the automatic
  sync by listing the template's `sync::service::run_task` in its tasks.
- **Updates and the About page** (2026-12-06, ABT-02): one rule, the `updates_can_install` command,
  decides what the About page offers. The application can replace itself on a desktop build that is
  neither the Windows portable version nor a development build, where the platform allows it: always
  on Windows (the installer elevates), for a Linux AppImage in a writable folder, for a macOS `.app` in
  a writable folder. There the check reads `tauri-plugin-updater`'s signed manifest and the action is
  **Update and restart**; elsewhere (Android included) the check reads the GitHub Releases and the
  action is **See the release**. The changelog always comes from the GitHub Releases of
  `repository` of the identity: published releases (no draft, no pre-release) newer than the running
  version by semantic version comparison, newest first. The check runs at start and every six hours,
  silently when it fails; only the manual button reports a failure. The About page names no
  application: it takes a typed `AboutInfo`, filled from `app.identity.json`, and the name and
  version of Tauri's `getName()` and `getVersion()`.

## 5. Themes

- **Application styles** (2026-12-05): an application can extend the template's themes with its own
  styles, without editing the template.
- **Included themes** (2026-12-05): twelve, with Catppuccin Frappé as the default: Catppuccin Frappé,
  Latte, Macchiato and Mocha; Nord Snow Storm, Frost and Aurora; Gruvbox Material dark and light;
  Tokyo Night, Tokyo Night Storm and Tokyo Night Light. Snow Storm is a light theme; Frost and
  Aurora are dark themes on Nord's Polar Night backgrounds, accented with the colors of the Nord
  group they are named after.
