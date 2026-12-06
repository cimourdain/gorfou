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
- **Plain JSON for now:** Story CPP adds encryption inside `AppStorage`, without changing its callers.
- **Errors:** the commands reject with a message the page can show; the content is never logged.
