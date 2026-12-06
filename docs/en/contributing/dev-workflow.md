# Development workflow

This page follows a change from a pull request to a published release that installed desktop apps
can update to:

1. Open a pull request with [conventional commit messages](#commit-messages). The
   [pull request checks](#pull-request-checks) run on it.
2. Merge it into `main`. The [documentation site](#documentation-site) is published, and the
   [release workflow](#releases) opens or updates the release pull request.
3. Merge the release pull request. The workflow creates the release, then builds and attaches
   the packages.

The [workflows](#workflow-files) are in `.github/workflows/`, and the local actions they share in
`gorfou/actions/`. Creating a repository from the template and updating it from the template are
in the [Gorfou section](../gorfou/index.md).

Two repository settings must be changed by hand, since no file of the
repository can set them:
[let GitHub Actions create pull requests](#allowing-the-release-pull-request-once) and
[enable GitHub Pages](#enabling-github-pages-once). For desktop updates,
[set up a signing key](#desktop-auto-update-signing) too.

## Workflow files

Each workflow is a pair of files. The jobs are in a
[reusable workflow](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)
of the template, which a template update replaces: don't edit it in a repository created from the
template. A short file of the repository holds the triggers, the permissions and the call.

| Repository file            | Template file                       | Check names                         |
| -------------------------- | ----------------------------------- | ----------------------------------- |
| `ci.yml`                   | `template-ci.yml`                   | `ci / lint`, `ci / build-linux`...  |
| `conventional-commits.yml` | `template-conventional-commits.yml` | `conventional-commits / commitlint` |
| `release.yml`              | `template-release.yml`              | `release / release-please`...       |
| `docs.yml`                 | `template-docs.yml`                 | `docs / build-docs`...              |

Use these check names in branch protection rules.

### Adding jobs

How a repository adds its own jobs, what each call takes and gives, and what it must keep are in
[Workflows and releases](../gorfou/workflows.md#adding-jobs). `make tests` checks the callers
(`gorfou/scripts/workflows.test.mjs`).

## Commit messages

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), with the rules
of `@commitlint/config-conventional`. They are in `gorfou/config/commitlint.cjs`, which
`commitlint.config.cjs` extends with the repository's own rules (see
[Configuration](./architecture.md#configuration)):

```text
<type>(<optional scope>): <description>
```

[release-please](https://github.com/googleapis/release-please) reads them to choose the next version
and to write the changelog, from the sections of the [release configuration](#release-configuration).
The template's are:

| Type       | Changelog section |
| ---------- | ----------------- |
| `feat`     | Features          |
| `fix`      | Bug Fixes         |
| `perf`     | Performance       |
| `revert`   | Reverts           |
| `refactor` | Refactoring       |
| `docs`     | Documentation     |
| `test`     | Tests             |
| `build`    | Build             |
| `ci`       | CI                |
| `chore`    | Not shown         |
| `style`    | Not shown         |

A `!` after the type (`feat!: ...`), or a `BREAKING CHANGE:` footer, marks a breaking change. By
release-please's default rules, a breaking change raises the major version, `feat` the minor one,
and other releases the patch one.

The `Conventional Commits` workflow (`conventional-commits.yml`, calling
`template-conventional-commits.yml`) checks every commit of a pull request when it is opened,
reopened or receives new commits. It does not check the pull request's title, nor what is pushed to
`main`. release-please reads the commits of `main`: if you squash merge, make sure the resulting
commit message follows the convention.

To check a message before committing, from the repository root, after `make install`:

```sh
echo "fix: keep the window size" | pnpm exec commitlint
```

## Pull request checks

The `CI` workflow (`ci.yml`, calling `template-ci.yml`) publishes nothing.

| Job             | Pull request | Push to `main` | What it does                                                               |
| --------------- | ------------ | -------------- | -------------------------------------------------------------------------- |
| `lint`          | Yes          | Yes            | `make lint-check`, then `pnpm docs:build`, which fails on a dead link      |
| `typecheck`     | Yes          | Yes            | `make typecheck`                                                           |
| `test`          | Yes          | Yes            | `make tests`                                                               |
| `build-linux`   | Yes          | No             | Unpacked build, `local` flavor, on Ubuntu                                  |
| `build-windows` | Yes          | No             | Unpacked build, `local` flavor, on Windows                                 |
| `build-macos`   | Yes          | No             | Unpacked build, `local` flavor, on macOS                                   |
| `build-android` | Yes          | No             | A stub: it builds and checks nothing, and succeeds with a notice saying so |

- Each desktop build job keeps its binary as a workflow artifact for 7 days.
- A newer commit on the same pull request, or on `main`, cancels the run still in progress.
- Both this workflow and the commit check skip all their jobs on a pull request whose branch name
  starts with `release-please` (a fork's branch of that name is checked). Don't give your own branches such a name.
- The `gorfou/actions/setup-build` action installs the toolchains, from the versions the project
  files pin.

## Releases

The `Release` workflow (`release.yml`, calling `template-release.yml`) runs on every push to `main`.
It does not wait for the `CI` workflow of that push.

### Allowing the release pull request, once

Open Settings → Actions → General and, under "Workflow permissions", enable **Allow GitHub Actions
to create and approve pull requests**. Without it, the `release-please` job cannot open the release
pull request and fails. An organization can lock this setting: change it there first.

### Release configuration

release-please reads `.release/release-please-config.json` and cannot extend a base file, so that
file is generated and committed. Don't edit it. It is built from, each one winning over the ones
above it:

| Source                                   | Owner      | Holds                                                  |
| ---------------------------------------- | ---------- | ------------------------------------------------------ |
| `gorfou/config/release-please.base.json` | Template   | The release type, tag format and changelog sections    |
| `app.identity.json`                      | Repository | `packageName`, as `packages["."]["package-name"]`      |
| `.release/release-please.app.json`       | Repository | Optional: the repository's own release-please settings |

`node gorfou/scripts/sync-identity.mjs` writes it. With `--check`, which `make lint` and
`make lint-check` run, it fails when the file is out of date.

What `release-please.app.json` adds or changes, how it merges and examples are in
[Release configuration](../gorfou/workflows.md#release-configuration).

The template repository uses `extra-files` there to update `version` in
`gorfou/template.json` at each of its releases. According to release-please's
[JSON updater](https://github.com/googleapis/release-please/blob/main/src/updaters/generic-json.ts),
only the `X.Y.Z` part of the string at `jsonpath` is replaced, so the tag keeps its `v`. The
[setup of a new repository](../gorfou/new-repository.md#what-the-setup-changes) removes that entry.

Neither the sync script nor this configuration writes the release manifest, `CHANGELOG.md` or the
app's version: only release-please does, in its release pull request.

### The release pull request

On a push to `main` with changes to release, release-please opens a release pull request, or updates
the open one. It holds the new version in `package.json` and
`.release/release-please-manifest.json`, and the new entries of `CHANGELOG.md`. Never edit those by
hand. In the template repository, it also holds the new tag in `gorfou/template.json`.

- **First version.** The manifest starts at `0.0.0`. The first release's version is the one the
  first release pull request proposes.
- **The app's version** is `package.json`'s: `gorfou/backend/host/tauri.conf.json` reads it from
  there. The crates' `Cargo.toml` are not bumped, so their version does not tell which release you
  have.
- **Its checks.** The workflow opens the pull request with the default `GITHUB_TOKEN`. According to
  [GitHub's documentation](https://docs.github.com/en/actions/concepts/security/github_token), the
  workflows it would trigger don't start by themselves: they wait for someone with write access to
  approve them. Their jobs are skipped for this branch anyway. If your branch protection requires
  those checks, approve the runs before merging.

### What merging it does

In the template's repository, first [name the upgrade notes](./template.md#naming-the-upgrade-notes)
after the version.

Merging the release pull request is what releases. release-please tags the version (`v` followed by
the version number) and creates the GitHub release. The release is public at once, before any
package is attached. The other jobs then run, only when a release was created:

| Job                       | What it does                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `release-please`          | After creating the release, appends the documentation site's address to its notes                                   |
| `updater-signing`         | Runs `gorfou/scripts/updater-signing.mjs` to decide whether the builds sign [updates](#desktop-auto-update-signing) |
| `build-linux`             | Attaches the AppImage, deb and rpm packages (x86_64), built on Ubuntu 24.04                                         |
| `build-windows`           | Attaches the NSIS and MSI installers and the portable `.zip` (x86_64)                                               |
| `build-macos`             | Attaches a universal disk image (Apple Silicon and Intel)                                                           |
| `publish-update-manifest` | Signed releases only, after the three desktop builds: attaches `latest.json`                                        |
| `build-android`           | A stub: it attaches nothing, and succeeds with a notice saying so                                                   |

The builds check out the release's tag, use the `release` [flavor](./local-usage.md#build-flavors)
and no cache.

The documentation link is `https://<owner>.github.io/<repo>/`, or `https://<owner>.github.io/` for a
repository named `<owner>.github.io`. The site is not tied to the release: see
[Documentation site](#documentation-site).

The `describe-release` job of `release.yml` then says, at the top of the release notes, that the
attached packages are builds of the template's example application. It runs only in the template's
own repository: in a repository created from the template it leaves the notes as they are, and you
can remove it.

### When a release job fails

- **Use "Re-run failed jobs".** It keeps what the `release-please` job reported, so the failed jobs,
  and those waiting for them, run for the same release. A file already attached is replaced.
- **"Re-run all jobs"** also finds the release by its tag, but builds every package again.
- **A re-run changes no code.** It uses the same workflow file and builds the same tag. It helps
  after a passing failure or a corrected repository setting. A fix to the code or to the workflow
  needs a new release.
- **If the `release-please` job itself fails after creating the release** (for instance while adding
  the documentation link), re-run it with "Re-run failed jobs". On a re-run, it first looks for a
  `v*` tag on the pushed commit: when there is one, it skips release-please and builds that release.

### Limitations

- **No code signing.** No package is signed for Windows or macOS, which warn about it or block it:
  see [Installation](../guide/usage/installation.md). Update signing, below, is a separate thing.
- **No Android package.** Both Android jobs are stubs until the Android project exists (Story AND in
  the backlog).

## Desktop auto-update signing

An installed desktop app updates itself with Tauri's
[updater plugin](https://v2.tauri.app/plugin/updater/). It installs an update only when its
signature matches the public key the app was built with. Android has no such update. No screen of
the app checks for updates yet (Story ABT in the backlog).

**The template ships without a key**: the application folder's `backend/tauri.app.conf.json`
(`app/backend/tauri.app.conf.json` here) holds the placeholder
`REPLACE_WITH_TAURI_UPDATER_PUBLIC_KEY`. Until the setup below is done, releases go on, but they
carry no update signature and no `latest.json`.

`gorfou/scripts/updater-signing.mjs` enables signing only when the public key is not the
placeholder (nor empty) and the `TAURI_SIGNING_PRIVATE_KEY` secret exists. Otherwise it says what is
missing, in a notice while there is no public key, and in a warning when there is one but no secret.
It never receives the private key.

### Setting it up, once

Run these from the repository root, on your own computer, after `make install`.

1. **Generate the keypair.** Choose a password when asked.

   ```sh
   pnpm tauri signer generate -w ~/.tauri/%PACKAGE_NAME%.key
   ```

   It writes the private key to `~/.tauri/%PACKAGE_NAME%.key` and the public key to
   `~/.tauri/%PACKAGE_NAME%.key.pub`.

2. **Commit the public key.** In `app/backend/tauri.app.conf.json`, replace the value of
   `plugins` → `updater` → `pubkey` with the whole content of the `.pub` file (one line). Give the
   text itself, not the file's path.

3. **Store the private key and its password as repository secrets**, with the
   [GitHub CLI](https://cli.github.com/), or under Settings → Secrets and variables → Actions.

   ```sh
   gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/%PACKAGE_NAME%.key
   gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD
   ```

   The second command asks for the password. If the key has none, skip it. The release workflow
   reads repository (or organization) secrets, which `release.yml` passes to the template's jobs: they
   name no GitHub environment.

4. **Back up the private key and the password** outside the repository. Never commit the private
   key. Installed apps accept only updates signed with the key matching their public key: if it is
   lost, they can no longer update, and users have to install a new version by hand.

The release workflow does not check that the two keys belong together, and Tauri only warns in the
build log when they don't. After the first signed release, check that log for the warning.

### What a release publishes

When the secret exists and the public key is not the placeholder, the release workflow builds with
`gorfou/backend/host/tauri.updater.conf.json`, which sets `bundle.createUpdaterArtifacts`. Local builds and
pull request builds never use that file, so they need no key.

| System  | Update bundle                       | Attached with it |
| ------- | ----------------------------------- | ---------------- |
| Linux   | The AppImage, deb and rpm packages  | One `.sig` each  |
| Windows | The NSIS and MSI installers         | One `.sig` each  |
| macOS   | The universal app, as `.app.tar.gz` | Its `.sig`       |

Once the three desktop builds have succeeded, the workflow downloads the release's `.sig` files and
runs `gorfou/scripts/updater-manifest.mjs`, then attaches the `latest.json` it writes. The
manifest holds the version (from `package.json`), the release's notes and date and, for each system,
processor and package type, the address of the bundle and its signature. The AppImage (Linux) and
the NSIS installer (Windows) are also the choice when the package type has no entry of its own. The
macOS bundle is listed for both Apple Silicon and Intel. The script fails, and writes nothing, when
a bundle or a signature is missing.

The app reads
`https://github.com/%REPOSITORY%/releases/latest/download/latest.json`, an address
`gorfou/scripts/sync-identity.mjs` writes from `app.identity.json`. Therefore:

- The repository's releases must be public: the app sends no credentials.
- From the moment a release is created until `latest.json` is attached, and for a release made
  without signing, update checks fail since the latest release has no manifest.
- A failed desktop build leaves the release without `latest.json`. Use
  ["Re-run failed jobs"](#when-a-release-job-fails).
- If you add the key or the secret after a release was built without signing, neither "Re-run failed
  jobs" nor "Re-run all jobs" signs it: the next release is signed.

## Documentation site

On every push to `main`, the `Documentation` workflow (`docs.yml`, calling `template-docs.yml`)
builds the documentation in the release [flavor](./local-usage.md#build-flavors) and deploys it to GitHub Pages, at
the repository's Pages address. The site therefore describes `main`,
which can be ahead of the latest release. To publish again without a push, run the workflow by hand
(Actions → Documentation → Run workflow, on `main`).

### Enabling GitHub Pages, once

This is a repository setting, which no file of the repository can set. Open Settings → Pages and,
under "Build and deployment", set **Source** to **GitHub Actions**. Without it, the `deploy-docs`
job fails. A private repository needs a GitHub plan that includes Pages.

### Base path

GitHub Pages serves the site at `https://<owner>.github.io/<repo>/`, or at the root of the domain
for a repository named `<owner>.github.io`. The base path comes from `repository` in
`app.identity.json`, and applies only to a build made with `DOCS_PAGES=true`, as the documentation
workflow does. `make docs-dev`, `make build-docs` and `make run-build-docs` serve the site at `/`. A custom
domain is not handled: it would serve the site at its root, while the build expects `/<repo>/`.

To check the published form locally, give the variable to both commands, then open the address the
preview prints, followed by the base path:

```sh
DOCS_PAGES=true pnpm docs:build
DOCS_PAGES=true pnpm docs:preview
```
