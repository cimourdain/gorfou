# Saving the template's data

Every feature of the template that saves something (the List presets, later the themes and the
settings) goes through one backend component, `AppStorage`
(`gorfou/backend/plugin/src/app_storage.rs`), and the frontend asks for it through typed commands:
it never touches the file system. The application's own elements are in its
[database](./list.md#storage-components) instead.

Names are lowercase letters, digits and dashes starting with a letter (`presets`, `custom-themes`):
a name can't lead outside the application's data folder, and each item is the file `<name>.json`.

## Items

```ts
import { storageDelete, storageLoad, storageSave } from '@template/frontend'

await storageSave('theme', { name: 'dark' })
const theme = await storageLoad('theme') // { name: 'dark' }, or null when never saved
await storageDelete('theme')
```

## Collections

A collection is a list of items with an identifier, which also records each item's modification date
and each deletion, for the synchronization (Story SYN):

```ts
import { collectionGet, collectionPut, collectionRemove } from '@template/frontend'

await collectionPut('bookmarks', 'recent', { title: 'Recent' }) // adds or replaces
await collectionRemove('bookmarks', 'recent') // records the deletion
const { items, deletions } = await collectionGet('bookmarks')
```

## Guarantees

- **An interrupted write keeps the former content:** a write goes to a temporary file, then a
  rename replaces the file.
- **A damaged item is reported and never silently replaced:** reading it fails with a message and
  leaves the file as it is; a save over it first copies it to `<name>.damaged.json`.
- **Encrypted when a password is set:** `AppStorage` seals what it writes and opens what it reads, without changing its callers; see [Encryption and the data folder](./encryption.md).
- **Errors:** the commands reject with a message the page can show; the content is never logged.

## Export and import

Settings → Import/Export (the template's `import-export` settings section) saves and restores the
presets, the custom themes, the settings and the application's data as one JSON file. The code is in
`gorfou/frontend/src/exchange.ts`:

```ts
import { applyImport, gatherExport, parseExport } from '@template/frontend'

const file = await gatherExport({ presets: true, customThemes: true, settings: false, data: true })
const parsed = parseExport(JSON.stringify(file)) // { ok: true, file } or { ok: false, reason }
if (parsed.ok)
  await applyImport(parsed.file, {
    presets: true,
    customThemes: false,
    settings: false,
    data: true
  })
```

The file has a `formatVersion` (2; files of version 1, which held presets and custom themes only, are
still read), the `app` that made it (the package name of `app.identity.json`, which an import must
match), `exportedAt` and the chosen parts: `presets` and `customThemes` (collections: each item with
its `id`, `modified` date and `data`, and the `deletions`), `settings` (`selectedTheme`) and `data` (the
`elements`, with their dates, and the `deletions`). Only these parts are ever written: no secret, no
password, no path of this computer. The data goes through the storage interface whatever the
database, and is checked against the structure (`elements_import`) before anything is replaced; a
failure while writing puts back what was replaced.

The save and open dialogs come from Tauri's dialog plugin (`dialog:default`, granted in the template's
capability), and the file is written and read by the `file_write_text` and `file_read_text` commands.
