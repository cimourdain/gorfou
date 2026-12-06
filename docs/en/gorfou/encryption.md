# Encryption and the data folder

The optional password of **Settings → General** encrypts everything the application persists, whatever
database it chose, and the data folder can be moved. This page says how, what it changes for each
database, and lists every file. What a user sees is in the
[General settings](../guide/usage/features/general.md).

## The scheme

- A random 256-bit **data key** encrypts the content with **AES-256-GCM** (authenticated: an altered
  text is refused, never decrypted into garbage).
- The password only protects that key: **Argon2id** (19 MiB, 2 passes, 1 lane, stored with the key)
  derives a key from the password and a random 32-byte salt, which seals the data key into the
  **marker file**, `security.json`, kept in clear. A wrong password fails to open the sealed data key
  before any data is touched, so it fails fast with "wrong password".
- Changing the password re-seals the data key alone: **no data is rewritten**, so it can't be
  interrupted half-way. The password and the derived key are never written; the data key lives in
  memory while the application runs.
- A sealed text is `gorfou-enc:1:` followed by the Base64 of a random nonce and the ciphertext.
- **There is no recovery**: losing the password loses the data (see
  DECISIONS.md, section 4).

The code is `gorfou/backend/plugin/src/security.rs` (the marker, the keys, `Security`), the sealing
inside `AppStorage` for the JSON items and `EncryptedStorage`
(`storage/encrypted.rs`) for the database.

## Setting, changing and removing the password

| Action | What happens                                                                                       | If interrupted                                                                                                                            |
| ------ | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Set    | The marker is written first, then every item and the database are rewritten sealed.                | Data not yet rewritten is still readable (clear data is read while a password is set); the next unlock rewrites the items still in clear. |
| Change | Only the marker is rewritten, atomically.                                                          | Either password works, never neither.                                                                                                     |
| Remove | The current password is checked, everything is rewritten in clear, **then** the marker is deleted. | The marker is still there: the password is still asked, and removing it again completes.                                                  |

A command is refused with "wrong password" before anything changes.

## What each database implies

The database's content is protected by `EncryptedStorage`, a wrapper over any implementation of the
`Storage` trait: each element's **title and values are sealed together** into one text, stored under
the key `$enc`; the identifier and the modification date, and the records of deleted elements, stay in
clear because the merge of a later Story and the database's own keys need them. An implementation
needs no change.

|                      | JSON (`JsonStorage`)                                                                                                   | SQLite (`SqliteStorage`)                                                                        | PostgreSQL (`PostgresStorage`)                                                                 | Your own implementation                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Encrypted            | titles and values                                                                                                      | titles and values (the `title` column holds an empty text, `content` the sealed one)            | the same, on the server                                                                        | whatever `EncryptedStorage` wraps: titles and values      |
| Readable             | the file's name, the number of elements, identifiers, dates, sizes                                                     | table and column names, the number of rows, identifiers, dates, sizes                           | the same, and who connects, from where, and the table sizes                                    | the same kinds                                            |
| Can no longer        | read the file by hand                                                                                                  | `WHERE`, `ORDER BY`, indexes or constraints **on titles and values**: it holds only sealed text | the same                                                                                       | the same: search, filters and sort run in the application |
| Performance and size | the whole file is rewritten on each change, as before; a sealed element is about a third larger (Base64) plus 28 bytes | the same per row                                                                                | the same per row, plus the network                                                             | one seal per element on each write                        |
| Backup               | copy the folder, including `security.json`: **without it the files can't be opened, even with the password**           | copy the file and `security.json`                                                               | dump the database and keep `security.json` of each computer; restoring needs the same password | the same                                                  |

For a server, **the protection is on the data, not on the connection**: the server's own password is
the application's (see [the PostgreSQL implementation](./list.md#storage-components)) and is kept
outside this scheme. **Several computers or users sharing one database share the data key**: each
needs the same `security.json` (copy it with the same password), and a password set on one computer is
not known to another. Relocating the data folder never moves a server's data.

## Relocating the data folder

A pointer, `location.json`, written in the **default** folder (which never moves), says where the data
lives; `move.json` holds a requested move until the next start performs it, before anything is
opened:

1. the current folder's files are copied to the new folder and each copy is **compared byte for byte**;
2. the pointer is switched, and the former folder is kept (`previous` in the pointer) until the user
   deletes it;
3. a folder that already holds data is used as it is, and a folder inside the current one (or the
   reverse) is refused; a failure leaves the pointer alone and is shown once.

Only local files move, and `security.json` goes with them. A move does not yet wait for background
tasks (their Story adds it). `GORFOU_DATA_DIR` replaces the default folder and bypasses the pointer.

## Every file of the data folder

| File                               | Holds                                                          | Encrypted                                 | Name or folder name changes with a password |
| ---------------------------------- | -------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| `security.json`                    | the sealed data key, the salt and the cost                     | **no**, never                             | no                                          |
| `location.json`, `move.json`       | where the data lives, a requested move (in the default folder) | **no**                                    | no                                          |
| `presets.json`                     | the List presets                                               | yes                                       | no                                          |
| `theme.json`, `custom-themes.json` | the theme in use, the custom themes                            | yes                                       | no                                          |
| `<name>.damaged.json`              | a copy of an item found damaged                                | as the item was                           | no                                          |
| `elements.json`                    | the example's elements (JSON implementation)                   | titles and values; ids and dates in clear | no                                          |
| `*.sqlite`                         | the elements, with SQLite                                      | titles and values                         | no                                          |
| `logs.json`                        | the logs                                                       | yes                                       | no                                          |
| `sync-*.json`                      | the sync's settings, secrets, state, versions and copies       | yes                                       | no                                          |

File and folder names, sizes and dates stay readable: hiding them is not a goal, and the data folder
is the identifier's. A new file the application adds goes through `AppStorage` and is encrypted with
the others; an application's own database file is named to `AppStorage::with_external`, so that
re-encryption leaves it to its `EncryptedStorage`.

A test (`only_the_storage_components_write_files`) fails when backend code writes a file outside the
storage components.

## Example: the elements file with and without a password

`app/backend/src/data.rs` has an end-to-end test: the example's elements file holds the mock values
without a password, none of them once one is set, they come back after unlocking, and the file is
plain again once the password is removed. The same checks (`protection_holds`) run over SQLite, and
over PostgreSQL when `GORFOU_TEST_POSTGRES` names a server.
