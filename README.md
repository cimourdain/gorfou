# 🐧 Gorfou

Gorfou is a starting point for desktop and mobile applications built with Tauri and Vue.

This repository is a **template**: a project generated from it starts from this code and then
renames it to its own identity. To do that, follow [Using this template](#using-this-template).

## Using this template

The [Gorfou section](https://cimourdain.github.io/gorfou/gorfou/) of the documentation leads you through it:

- [Creating a repository](https://cimourdain.github.io/gorfou/gorfou/new-repository.html): edit `app.identity.json`, the one source of the
  app's names, identifier and repository, then run `make template-setup`.
- [Starting a new project](https://cimourdain.github.io/gorfou/gorfou/new-project.html), up to its first release.
- [Ownership](https://cimourdain.github.io/gorfou/gorfou/ownership.html) and [Customizing](https://cimourdain.github.io/gorfou/gorfou/customizing.html): what you may edit and
  where your code goes.
- Usage examples of what the template exposes, such as
  [pages and settings sections](https://cimourdain.github.io/gorfou/gorfou/pages.html) and
  [backend commands](https://cimourdain.github.io/gorfou/gorfou/backend.html).
- [Updating from the template](https://cimourdain.github.io/gorfou/gorfou/updating.html), with `make template-update VERSION=vX.Y.Z`.

## Quickstart

Install the [latest release](https://cimourdain.github.io/gorfou/guide/usage/installation.html) (on Windows, an installer or a [portable `.zip`](https://cimourdain.github.io/gorfou/guide/usage/installation.html#portable-version)), or run the app from its source code:
install the
[prerequisites](https://cimourdain.github.io/gorfou/contributing/local-usage.html#prerequisites), then, from the repository
root:

```sh
make install
make run-dev
```

The app currently shows only a starter screen: its pages are not built yet. See the
[Quickstart guide](https://cimourdain.github.io/gorfou/guide/usage/quickstart.html) for what to expect.

## Documentation

The documentation is published at <https://cimourdain.github.io/gorfou/>, from the `main` branch:

- [Installation](https://cimourdain.github.io/gorfou/guide/usage/installation.html)
- [Quickstart](https://cimourdain.github.io/gorfou/guide/usage/quickstart.html)
- [Features](https://cimourdain.github.io/gorfou/guide/features.html)
- [Gorfou: building an application from the template](https://cimourdain.github.io/gorfou/gorfou/)
- [Working on the template](https://cimourdain.github.io/gorfou/contributing/template.html)
- [Local usage](https://cimourdain.github.io/gorfou/contributing/local-usage.html)
- [Architecture](https://cimourdain.github.io/gorfou/contributing/architecture.html)
- [Development workflow](https://cimourdain.github.io/gorfou/contributing/dev-workflow.html)
- [Roadmap](https://cimourdain.github.io/gorfou/contributing/roadmap.html)

Its sources are in [docs/en/](./docs/en/); `make docs-dev` browses them locally.

## License

This project is licensed under the MIT License. See [LICENSE.md](./LICENSE.md) for the full text.
