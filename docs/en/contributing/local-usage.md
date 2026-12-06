# Local usage

This page lists what you need to work on the app locally, and how to run, build and check the app.
Use `make` targets rather than calling `pnpm` or `cargo` by hand: the targets select the Node and
Rust versions the project pins.

## Prerequisites

- **Node.js** 26 or later (`engines.node` in `package.json`). If you use
  [nvm](https://github.com/nvm-sh/nvm), install the major version with `nvm install 26`: the
  Makefile finds it under `$NVM_DIR` and uses it without `nvm use`. Without nvm, the `node` on your
  `PATH` must be recent enough, or the command stops with a message.
- **pnpm**, the version pinned in `packageManager` in `package.json` (currently `pnpm@12.24.0`). It
  must be on your `PATH`; `corepack enable` installs the pinned version. The Makefile does not
  install it for you.
- **Rust**, the channel pinned in `rust-toolchain.toml` (currently `1.100.1`), with `cargo` and
  `rustc` on your `PATH`. Install it with [rustup](https://rustup.rs/): rustup reads the pin and
  installs the right toolchain by itself, along with the `rustfmt` and `clippy` components. A Rust
  installed without rustup ignores the pin: the Makefile then only prints a warning when the
  versions differ.
- **Tauri system dependencies** for your platform (WebView, compiler and linker tools, and the
  libraries listed for your OS). Follow [Tauri's prerequisites guide](https://v2.tauri.app/start/prerequisites/).

Then, from the repository root:

```sh
make install
```

Run `make install` once before the other targets.

## Make targets

Run `make help` (also the default when you type `make` alone) to list the targets.
[Make targets](../gorfou/make.md) says what each one runs, which ones to use every day and how to
add your own.

## Running the app in development

Use `make run-dev`. It runs `node gorfou/scripts/tauri.mjs dev --flavor dev`, which passes the
application folder's configuration and the dev flavor's. Running `pnpm tauri dev` on its own passes
neither, so it fails: the template's Tauri configuration has no identifier.

### Notifications under `make run-dev`

The Settings' test notification works from `make run-dev` on Linux and macOS. On **Windows**, the
notification plugin only shows notifications for an **installed** application: a development run or
an unpacked build shows none, and the page reports the notification as sent all the same.

### Showing the icon in the Linux dash

`make run-dev` runs a bare binary, so on Linux the desktop (GNOME's Dash, for instance) shows a
generic icon: it looks for an installed `.desktop` file named after the window's application id,
which is the identifier of `app.identity.json`. To get the dev icon, create the entry once, from
the repository's root (the values below are those of `com.example.gorfou`; use your identifier,
and the display name of the dev flavor):

```bash
mkdir -p ~/.local/share/applications ~/.local/share/icons/hicolor/128x128/apps
cp app/resources/icons-dev/128x128.png ~/.local/share/icons/hicolor/128x128/apps/com.example.gorfou.png
cat > ~/.local/share/applications/com.example.gorfou.desktop <<EOF
[Desktop Entry]
Type=Application
Name=Gorfou - DEV
Exec=$PWD/target/debug/app-host
Icon=com.example.gorfou
Terminal=false
Categories=Development;
StartupWMClass=app-host
NoDisplay=true
EOF
update-desktop-database ~/.local/share/applications
```

Then run `make run-dev`. If the icon doesn't show, log out and in again so the desktop reloads its
entries. The entry belongs to your machine, not to the repository: nothing is committed.

### Log levels

The backend and the frontend share one logger (see [Logging](../gorfou/logging.md)). Its default
level depends on the flavor: `verbose` for `make run-dev` (dev), `debug` for a local build and
`info` for a release. The `LOG_LEVEL` environment variable replaces it, whatever the flavor; to run
in dev at `info`:

```bash
LOG_LEVEL=info make run-dev
```

The accepted values are `error`, `warn`, `info`, `debug` and `verbose`, in any case.

## Building the app

- To check that the app packages without creating installers, use `make build-system-unpacked`. It
  is also the build to run when a change could affect packaging.
- To build the installers for your system, use the target for your OS: `make build-linux`,
  `make build-win` or `make build-mac`. Each one refuses to run on another OS, since the native
  toolchains are not cross-compiled here. `make build-linux` has not been verified yet.
- `make build-android` does not work yet.

## Build flavors

The app comes in three flavors. Each one has its own window title and icon, so you can tell a dev
or local build from a release at a glance. The flavor is set by the command you run, not by a
setting in the app.

| Flavor    | Produced by                                                                                              | Window title               | Icon (source SVG)                           |
| --------- | -------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------- |
| `release` | `node gorfou/scripts/tauri.mjs build` (no flavor overlay), meant for the CI release build                | `%APP_NAME%`               | Light purple (`app/resources/app-icon.svg`) |
| `local`   | `make build-system-unpacked`, `make build-linux`, `make build-win`, `make build-mac`, `make run-build-*` | `%APP_NAME% - Local Build` | Green (`app/resources/app-icon-local.svg`)  |
| `dev`     | `make run-dev`                                                                                           | `%APP_NAME% - DEV`         | Peach (`app/resources/app-icon-dev.svg`)    |

- **The CI's pull request builds** are `local` too: they run the same command as
  `make build-system-unpacked`.
- **Titles** come from `appDisplayName()` in `gorfou/frontend/src/appFlavor.ts`, which adds the flavor's
  suffix to the name in `app.identity.json`. The Rust side sets the window title from the product
  name of the running config, after the identity's optional `emoji` (see
  [Window title](../gorfou/tauri.md#window-title)).
- **Icons** draw the same 🐧 on a background of the flavor's color. `make icons` generates them
  in the application folder's `resources/`, from its `app-icons.toml`: each flavor's SVG, then its
  files in `icons-release/`, `icons-local/` and `icons-dev/`. Change the values file rather than
  these generated files, which are committed (see [Application icons](#application-icons)). The
  `local` and `dev` configs (`app/backend/tauri.local.conf.json` and
  `app/backend/tauri.dev.conf.json`) override the product name and point the bundle icons to their
  folder. The release flavor has no overlay: `app/backend/tauri.app.conf.json` alone.
- **Dev windows look different on purpose.** A window whose title ends in `%APP_NAME% - DEV`, with a peach icon,
  is a development run, not a broken release.
- **Documentation site.** The site mirrors the flavors: `make docs-dev` (`docs:dev`) shows the dev
  title and icon, `make build-docs` and `make run-build-docs` show the local ones, and the CI's
  `docs:build` (without `APP_BUILD=local`) shows the release ones. The favicon is the flavor's SVG,
  and the title comes from `appDisplayName()`. The published site is of the release flavor (see
  [Documentation site](./dev-workflow.md#documentation-site)).

All three flavors share the same data directory. They use the same identifier
(`com.example.gorfou` in `app.identity.json`), so a dev or local build reads and writes the
same app data as a release installed on the same machine.

On Linux, the local and release packages likely share the same binary name (`packageName` in
`app.identity.json`, `%PACKAGE_NAME%`), so they likely cannot be installed side by side. This is an
untested inference.

## Application icons

The three flavors' icons are drawn by `gorfou/tools/icon-generator/`, a command-line tool of its
own (its own crate, outside the repository's Cargo workspace). Changing the icons, the values file,
the tool's arguments, fonts, logs and limitations are in [Application icons](../gorfou/icons.md).

## Documentation placeholders

In any page under `docs/en/`, the site replaces the app name, package name, identifier and repository placeholders (`%APP_NAME%`,
`%PACKAGE_NAME%`, `%IDENTIFIER%` and `%REPOSITORY%`, listed in `gorfou/vitepress/identityPlaceholders.ts`)
with the values of `app.identity.json` when it is built, code blocks included. Use them instead of
typing those values. `make tests` also runs the tests of the documentation helpers.
