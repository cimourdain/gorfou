# Logging

The template gives the application one logger, for the Rust backend and the frontend. Both write to
the same log, each entry with a timestamp, a source, a level and a message, on the standard output
and in the application's log file.

## Levels

From the least to the most detailed: `error`, `warn`, `info`, `debug` and `verbose` (`trace` in
Rust's `log` crate). An entry below the active level is not written. The level depends on the
build flavor:

| Flavor    | Built by                      | Default level |
| --------- | ----------------------------- | ------------- |
| `dev`     | `make run-dev`                | `verbose`     |
| `local`   | your machine (`make build-*`) | `debug`       |
| `release` | the release workflow (CI)     | `info`        |

The flavor is the `--flavor` of `gorfou/scripts/tauri.mjs`: it adds `gorfou/backend/host/tauri.flavor-<flavor>.conf.json`
to the Tauri configuration, which sets `plugins > template > flavor`. A repository created from
the template has nothing to set. When the application starts, it logs its level and where it comes
from:

```text
[2026-12-06][12:25:03][tauri_plugin_template::logging][INFO] Logging at the TRACE level, the default of the dev flavor
```

## Changing the level at startup

Set the `LOG_LEVEL` environment variable before starting the application, whatever its flavor:

```sh
LOG_LEVEL=info make run-dev
# Logging at the INFO level, set by LOG_LEVEL
```

The five level names are accepted, in any case. An unknown or empty value keeps the flavor's default
and logs a warning naming the accepted values. It applies to the backend's and the frontend's
entries. It can't be set on Android or iOS.

## Logging from the backend

Use the `log` crate in the application's plugin (`app/backend/`, which has it as a dependency):

```rust
log::info!("The user exported the list");
log::debug!("Writing the export file");
```

Never log a password, a secret or the content of the user's data. The source of an entry is its
Rust module.

## Logging from the frontend

`createLogger` of `@template/frontend` makes a logger whose entries start with a source, which
reaches the same log:

```ts
import { createLogger } from '@template/frontend'

const log = createLogger('reports')
log.info('The user opened the report') // [reports] The user opened the report
log.verbose('Reading 3 rows')
```

The five methods are `error`, `warn`, `info`, `debug` and `verbose`. The template also sends what
the code writes with `console.error`, `warn`, `info`, `log` and `debug` to the logger, with the
text of the arguments: an `Error` gives its message and an object only its type, so that no data
leaks. Outside the application's window, such as in a Vitest test, the entries only go to the
browser's console.

The frontend needs the `log:default` permission, which the template's capability grants.
