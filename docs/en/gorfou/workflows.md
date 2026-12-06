# Workflows and releases

The repository's workflow files call the template's ([Workflow files](../contributing/dev-workflow.md#workflow-files)). Add your
jobs and your release settings in your own files.

## Adding jobs

Add the repository's jobs to its own files, next to the call:

- **Permissions.** These files grant nothing by default: give each job what it needs, such as
  `contents: read` to check out.
- **Order.** `needs:` with the calling job's name (`ci`, `release`, `docs`) waits for all the
  template's jobs.
- **Release pull requests.** The template's jobs skip them; a job of your own needs the same `if` as
  theirs to skip them too.
- **Outputs.** Only the release call has some: see [`release.yml`](#releaseyml-using-the-outputs).

## Calling the template's workflows

What each call takes and gives. No reusable workflow of the template declares an input, so a call
has no `with:`.

| Template workflow                   | Called on                        | Permissions the calling job grants                         | Secrets                                                                          | Outputs                       |
| ----------------------------------- | -------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------- |
| `template-ci.yml`                   | `pull_request`, `push` to `main` | `contents: read`                                           | None                                                                             | None                          |
| `template-conventional-commits.yml` | `pull_request` only              | `contents: read`                                           | None                                                                             | None                          |
| `template-release.yml`              | `push` to `main`                 | `contents: write`, `issues: write`, `pull-requests: write` | `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, both optional | `release_created`, `tag_name` |
| `template-docs.yml`                 | `push` to `main`, or run by hand | `contents: read`, `pages: write`, `id-token: write`        | None                                                                             | None                          |

The examples below are whole repository files (without their comments), each with a job of your own
after the call. Keep your file's comments, and copy only the job you want. They were checked against
the template's workflow files, but not run on GitHub.

### `ci.yml`: a check of your own

`needs: ci` runs the job after the template's. It runs the `check-seed` target of
[Adding your own targets](./make.md#adding-your-own-targets), so add that target and its
script first. The `setup-build` action installs Node, pnpm and the dependencies; its `rust: 'false'`
input leaves Rust out.

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions: {}

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  ci:
    uses: ./.github/workflows/template-ci.yml
    permissions:
      contents: read

  check-seed:
    needs: ci
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: ./gorfou/actions/setup-build
        with:
          rust: 'false'
      - run: make check-seed
```

### `release.yml`: using the outputs

`release_created` is `true` when this run created a release, and `tag_name` is that release's tag.
`attach-license` uses both: after all the template's jobs, it checks out the tag and attaches
`LICENSE.md` to the release with the template's `upload-release-assets` action, whose inputs are
`tag` and `files` (one pattern per line, each of which must match a file).

```yaml
name: Release

on:
  push:
    branches: [main]

permissions: {}

jobs:
  release:
    uses: ./.github/workflows/template-release.yml
    permissions:
      contents: write
      issues: write
      pull-requests: write
    secrets:
      TAURI_SIGNING_PRIVATE_KEY: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY }}
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: ${{ secrets.TAURI_SIGNING_PRIVATE_KEY_PASSWORD }}

  attach-license:
    needs: release
    if: >-
      ${{ !cancelled() && needs.release.result == 'success'
      && needs.release.outputs.release_created == 'true' }}
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v7
        with:
          ref: refs/tags/${{ needs.release.outputs.tag_name }}
          persist-credentials: false
      - uses: ./gorfou/actions/upload-release-assets
        with:
          tag: ${{ needs.release.outputs.tag_name }}
          files: LICENSE.md
```

### `docs.yml`: after the site is published

```yaml
name: Documentation

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions: {}

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  docs:
    uses: ./.github/workflows/template-docs.yml
    permissions:
      contents: read
      pages: write
      id-token: write

  announce-docs:
    needs: docs
    runs-on: ubuntu-latest
    permissions: {}
    steps:
      - run: echo "The documentation of $GITHUB_SHA is published"
```

### `conventional-commits.yml`: check the pull request's title too

The template checks the commits, not the title, which a squash merge may use as its message. This
job runs on the same events as the call, so editing only the title doesn't run it again.

```yaml
name: Conventional Commits

on:
  pull_request:
    types: [opened, synchronize, reopened]

permissions: {}

jobs:
  conventional-commits:
    uses: ./.github/workflows/template-conventional-commits.yml
    permissions:
      contents: read

  title:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: ./gorfou/actions/setup-build
        with:
          rust: 'false'
      - env:
          TITLE: ${{ github.event.pull_request.title }}
        run: echo "$TITLE" | pnpm exec commitlint
```

## What the call must keep

- **Permissions.** What the calling job grants is the most the template's jobs can get; each of them
  asks only for its own part. When one asks for more than is granted, GitHub rejects the whole run.
- **Secrets.** `release.yml` passes the two [signing secrets](../contributing/dev-workflow.md#desktop-auto-update-signing) by name,
  so the template's jobs receive no other secret of the repository.
- **Concurrency.** Don't give a caller the group of a job it calls (`release-please`): GitHub would
  cancel the run as a deadlock.

`make tests` checks the permissions, the secrets and the concurrency groups
(`gorfou/scripts/workflows.test.mjs`). It reads the files without a YAML parser, so write the
callers' `jobs`, `permissions`, `secrets` and `concurrency` as indented blocks, not between braces.

## The Windows portable archive

The release's `build-windows` job also attaches `<product name>_<version>_x64-portable.zip`: the
release flavor's executable, the license and a `.portable` marker, in a folder named like the
archive. It is made by `gorfou/scripts/portable-archive.mjs` after `tauri build`; your repository
needs nothing for it. To make one by hand on Windows, after a build:

```sh
node gorfou/scripts/portable-archive.mjs --flavor local
# Building the local portable archive of C:\work\my-app
# Packing 3 files into My App - Local Build_1.2.3_x64-portable.zip
# Wrote C:\work\my-app\target\release\bundle\portable\My App - Local Build_1.2.3_x64-portable.zip
```

`make build-win` does both. The name and the version come from the application folder's
configuration (`productName` of the flavor, `mainBinaryName`) and `package.json`. Without the
executable of the build, the script stops with a message and writes nothing. Users' view of the
archive is in [Installation](../guide/usage/installation.md#portable-version).

## Release configuration

`.release/release-please-config.json` is generated and committed: don't edit it. Your settings go in
`.release/release-please.app.json`, which is optional and wins over the template's base
([its sources](../contributing/dev-workflow.md#release-configuration)).

`release-please.app.json` has the shape of a release-please configuration, with only what it adds or
changes. How it merges:

- Objects merge key by key, at any depth, `packages` and `packages["."]` included.
- Any other value replaces the one below. An array is replaced as a whole: to add one changelog
  section, list them all.
- A key cannot be removed, only given another value.
- To change a setting the base holds, set it under `packages["."]` too: release-please prefers a
  package's setting over the same one at the top level.

For instance, to also update the version written in a file of your own:

```json
{
  "packages": {
    ".": {
      "extra-files": [{ "type": "json", "path": "my-file.json", "jsonpath": "$.version" }]
    }
  }
}
```

Another example: name the changelog's sections, list the `chore` commits there, and have a breaking
change raise the minor version, not the major one, before 1.0.0 (release-please's
`bump-minor-pre-major`). `.release/release-please.app.json` then holds:

```json
{
  "packages": {
    ".": {
      "bump-minor-pre-major": true,
      "changelog-sections": [
        { "type": "feat", "section": "New", "hidden": false },
        { "type": "fix", "section": "Fixed", "hidden": false },
        { "type": "chore", "section": "Maintenance", "hidden": false }
      ]
    }
  }
}
```

If your file already has settings, such as `extra-files`, add these next to them. Then generate the
configuration, check it, and commit both files:

```sh
node gorfou/scripts/sync-identity.mjs
node gorfou/scripts/sync-identity.mjs --check
git diff .release/
```

In `.release/release-please-config.json`, `packages["."]` now holds `bump-minor-pre-major`, and its
`changelog-sections` are these three only, as a list is replaced as a whole.
