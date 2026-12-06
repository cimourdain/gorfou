# Make targets

Install the [prerequisites](../contributing/local-usage.md#prerequisites) first, and use `make` targets rather than calling
`pnpm` or `cargo` by hand.

Run `make help` (also the default when you type `make` alone) to list the targets.

The targets below are the template's, in `gorfou/template.mk`. The root `Makefile` includes that
file and is where a repository adds its own: don't edit `gorfou/template.mk` in a repository
created from the template. A target of the root `Makefile` with a `## description` is listed by
`make help`, can use the template's variables (such as `$(WITH_NODE)`, which selects Node), and a
prerequisite extends a template target without redefining it (`tests: my-tests`). The Rust checks
and tests cover the repository's Cargo workspace (the root `Cargo.toml`, `--workspace`): the
template's Tauri project and plugin (`gorfou/backend/`), the crate of the
[application folder](../contributing/architecture.md#application-folder), and any crate of the repository's own
listed in its `members`. The Tauri commands go through `gorfou/scripts/tauri.mjs`, which passes
the application folder's [Tauri configuration](./tauri.md#tauri-configuration).

| Target                  | Runs                                                                                                                                                                                                                                               | What it does                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `help`                  | (lists the targets)                                                                                                                                                                                                                                | Prints each target with its description.                                                                                                                                                                                                                                                                                                                         |
| `install`               | `pnpm install`                                                                                                                                                                                                                                     | Installs the JavaScript dependencies.                                                                                                                                                                                                                                                                                                                            |
| `template-setup`        | `node gorfou/scripts/template-setup.mjs`                                                                                                                                                                                                           | Turns a copy of the template into your project, once `app.identity.json` is edited. See [Creating a repository](./new-repository.md).                                                                                                                                                                                                                            |
| `template-update`       | `node gorfou/scripts/template-update.mjs --version <VERSION>`                                                                                                                                                                                      | `make template-update VERSION=vX.Y.Z` brings a template version into a repository created from the template. See [Updating from the template](./updating.md).                                                                                                                                                                                                    |
| `icon-fonts`            | `node gorfou/scripts/fetch-icon-fonts.mjs`                                                                                                                                                                                                         | Downloads the icon generator's fonts that are missing or altered. `icons` and `tests` run it first. See [Fonts](./icons.md#fonts).                                                                                                                                                                                                                               |
| `icons`                 | `cargo run --release` for `gorfou/tools/icon-generator` with `--config app/resources/app-icons.toml`, then `pnpm tauri icon` and `gorfou/scripts/sort-icns.mjs` for each flavor                                                                    | Regenerates the three flavors' icons in the application folder's `resources/`: the SVGs and the files in `icons-<flavor>/`. Commit what it changes. See [Application icons](./icons.md#application-icons).                                                                                                                                                       |
| `tests`                 | `pnpm test` && `pnpm test:scripts` && `cargo test --workspace`, then `cargo test` for `gorfou/tools/icon-generator`                                                                                                                                | Runs the Vitest tests (frontend and documentation), the script tests, and the Rust tests (the workspace's crates and the icon generator's).                                                                                                                                                                                                                      |
| `lint`                  | `pnpm lint` && `pnpm lint:identity` && `node gorfou/scripts/template-checksums.mjs` && `pnpm lint:md` && `cargo fmt --all --check` && `cargo clippy --workspace --all-targets -- -D warnings`, the last two also for `gorfou/tools/icon-generator` | Runs ESLint, the check of the identity sync and generated [release configuration](./workflows.md#release-configuration), the [template files' checksums](./updating.md#checksums), the Markdown lint, the Rust format check and Clippy (warnings are errors). **`pnpm lint` runs `eslint . --fix`, so it rewrites files in place**: review the changes it makes. |
| `lint-check`            | As `lint`, with `pnpm lint:check` (`eslint .`) instead of `pnpm lint`                                                                                                                                                                              | Runs the same checks as `lint` but rewrites no file, so it fails on what `lint` would silently fix. The CI runs it. ESLint warnings do not fail it.                                                                                                                                                                                                              |
| `typecheck`             | `pnpm typecheck` && `cargo check --workspace --all-targets`, then the same for `gorfou/tools/icon-generator`                                                                                                                                       | Type checks the frontend, the Node tooling and the documentation with `vue-tsc`, then the Rust crates with `cargo check`.                                                                                                                                                                                                                                        |
| `run-dev`               | `node gorfou/scripts/tauri.mjs dev --flavor dev`                                                                                                                                                                                                   | Starts the app in development mode, with hot reload, using the dev config.                                                                                                                                                                                                                                                                                       |
| `docs-dev`              | `pnpm docs:dev`                                                                                                                                                                                                                                    | Serves the documentation site locally with live reload.                                                                                                                                                                                                                                                                                                          |
| `build-system-unpacked` | `node gorfou/scripts/tauri.mjs build --flavor local --no-bundle`                                                                                                                                                                                   | Builds the app for your system as an unpacked binary, without creating packages (local config).                                                                                                                                                                                                                                                                  |
| `build-linux`           | `node gorfou/scripts/tauri.mjs build --flavor local`                                                                                                                                                                                               | Builds the Linux packages with the local config. Refuses on anything but Linux. Not verified yet.                                                                                                                                                                                                                                                                |
| `build-win`             | `node gorfou/scripts/tauri.mjs build --flavor local`, then `node gorfou/scripts/portable-archive.mjs --flavor local`                                                                                                                               | Builds the Windows installers with the local config, then the local flavor's portable archive (`target/release/bundle/portable/`). Refuses on anything but Windows.                                                                                                                                                                                              |
| `run-build-win`         | `build-win`, then starts the built `.exe`                                                                                                                                                                                                          | Builds the Windows installers and the portable archive, then runs the app. Refuses on anything but Windows.                                                                                                                                                                                                                                                      |
| `build-mac`             | `node gorfou/scripts/tauri.mjs build --flavor local`                                                                                                                                                                                               | Builds the macOS app and disk image with the local config. Refuses on anything but macOS.                                                                                                                                                                                                                                                                        |
| `run-build-mac`         | `build-mac`, then `open` on the built app                                                                                                                                                                                                          | Builds the macOS app, then runs it. Refuses on anything but macOS.                                                                                                                                                                                                                                                                                               |
| `build-android`         | (none)                                                                                                                                                                                                                                             | Always fails: the Android project is not initialized yet, so the target only prints that and exits with an error.                                                                                                                                                                                                                                                |
| `build-docs`            | `pnpm docs:build` (with `APP_BUILD=local`)                                                                                                                                                                                                         | Builds the documentation site. It fails on a dead internal link.                                                                                                                                                                                                                                                                                                 |
| `run-build-docs`        | `build-docs`, then `pnpm docs:preview`                                                                                                                                                                                                             | Builds the documentation site, then serves the build locally.                                                                                                                                                                                                                                                                                                    |

The `check-rust` step runs before the targets that use Rust (`install`, `icons`, `tests`, `lint`,
`lint-check`, `typecheck`, `run-dev`, `build-system-unpacked` and the build targets). It stops if
`cargo` or `rustc` is missing.

## Everyday use

From the repository root of your application:

```sh
make install                 # once, and after a dependency changes
make run-dev                 # run the app while you work on it
make docs-dev                # or serve the documentation while you write it
make lint                    # before committing: fixes what it can, then checks
make typecheck
make tests
make lint-check              # what the CI checks, without changing a file
make build-system-unpacked   # check that the app builds
make run-build-docs          # build the documentation, then serve it
```

`run-dev`, `docs-dev` and `run-build-docs` keep running until you stop them with Ctrl+C.
`make icons` is needed only after changing the [icons](./icons.md#application-icons), and
`make template-update VERSION=vX.Y.Z` brings a
[later template version](./updating.md).

## Adding your own targets

Write them in the root `Makefile`, below `include gorfou/template.mk`. For instance, a check of
your sample data that `make tests` also runs:

<!-- A make recipe needs its tab. -->
<!-- markdownlint-disable MD010 -->

```make
.PHONY: check-seed

check-seed: ## Check the sample data
	@$(WITH_NODE); node tools/check-seed.mjs

# `make tests` runs check-seed too, before the template's own tests.
tests: check-seed
```

<!-- markdownlint-enable MD010 -->

The recipe line starts with a tab. With this script as `tools/check-seed.mjs`:

```js
console.info('The sample data is valid')
```

`make check-seed` prints `The sample data is valid`, `make help` lists
`check-seed  Check the sample data`, and `make -n tests` shows that `tests` runs it.
