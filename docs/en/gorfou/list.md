# The List page and its data

The template provides a **List page** that works with the application's own data. The application
folder declares the data's **structure**, its **mock elements**, the **database** it chooses and the
list's **definition**; the template provides the page, the storage components and the commands. No
attribute name appears in `gorfou/`.

## What the application provides

Four things, all in the application folder (`app/`):

1. **The structure**, `app/data/structure.json`, read by the backend and the frontend: the label of
   the element's title and the attributes, each with a `key`, a `label` and a `type` (`text`,
   `number`, `boolean` or `date`).
2. **The mock elements**, `app/data/mocks.json`, and their pictures, `app/data/images/`: written
   into the database once, when it is empty (the pictures are embedded in the build).
   Existing data is never overwritten.
3. **The database**, chosen in `app/backend/src/data.rs`: this application uses the template's JSON
   implementation, `elements.json` in the data folder.
4. **The definition** of the list, `list` in `app/frontend/src/customization.ts`, from
   `app/frontend/src/list.ts`: the structure and the fields the search looks in.

```json
// app/data/structure.json
{
  "titleLabel": "Name",
  "attributes": [
    { "key": "owner", "label": "Owner", "type": "text" },
    { "key": "size", "label": "Size (MB)", "type": "number" }
  ]
}
```

```ts
// app/frontend/src/list.ts
import type { ListDefinition, ListStructure } from '@template/frontend'
import structure from '../../data/structure.json'

/** Search in the name. */
export const list: ListDefinition = {
  structure: structure as ListStructure,
  searchedFields: ['title']
}
```

`searchedFields` holds `title` and/or attribute keys: it is the default search mode, a regular
expression tested against those fields (`['title']` is the usual choice). Add `list` to the customization
(`export const customization: AppCustomization = { list, … }`) and the List page shows the
elements: one row per element, its title then each attribute labelled from the structure.

![The List page: three elements matching the search "^b|notes", each with its owner, size, archived flag and creation date](./images/list-search.png)

## Search modes

The default mode searches `searchedFields`. An application adds modes with `searchModes`: each one
has a `key` (kept in the address as `mode`), a `label`, an `icon` (a component, such as the ones
`svgIcon` makes) and the `fields` it searches. With at least one added mode, a button before the
search field shows the icon of the active mode and switches to the next one (wrapping around); with
none, the button is not shown. The default mode is `default`, its icon a magnifying glass and its
label the structure's `titleLabel`.

```ts
// app/frontend/src/list.ts
import { svgIcon, type ListDefinition, type ListStructure } from '@template/frontend'
import structure from '../../data/structure.json'

/** A person: a head above shoulders. */
const PersonIcon = svgIcon('person', [
  'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'M4 21a8 8 0 0 1 16 0'
])

export const list: ListDefinition = {
  structure: structure as ListStructure,
  searchedFields: ['title'],
  searchModes: [{ key: 'owner', label: 'Owner', icon: PersonIcon, fields: ['owner'] }]
}
```

![The List page searching by owner: the person button is active and "^ada" keeps Ada Example's elements](./images/list-search-owner.png)

## Storage components

- **`Storage`** (`gorfou/backend/plugin/src/storage/mod.rs`) is the interface any database
  implements: `read()` a whole `Snapshot` (elements and deletion records) and `write()` one, all or
  nothing. It knows nothing of the structure, dates or encryption.
- **`JsonStorage`** is the template's implementation: one JSON file, written through a temporary file
  and a rename, so that a failed write keeps the previous content. An unparsable file is reported
  and never overwritten.
- **`Database`** is the single layer every read and write goes through, whatever the
  implementation. It validates elements against the structure (an unknown attribute or a value of
  the wrong type is a `StorageError::Mismatch`, and stored data is left untouched), seeds an empty
  database, stamps each element's modification date and records each deletion. Each element has a
  stable `id`; Story SYN's merge reads the dates and the deletion records.
- **`list_elements`** is the template's command (`plugin:template|list_elements`, wrapped by
  `listElements()`): it reads the `Database` the application managed in its plugin's setup.

### SQLite and PostgreSQL

Both are optional features of the template's plugin: an application not choosing one builds none of
their dependencies. Both store each element's attributes in one JSON column, use only parameterized
queries (an attribute name never becomes SQL), write in one transaction (a failure keeps the previous
content) and pass the same `contract` tests as the JSON implementation.

To choose **SQLite**, enable the feature in `app/backend/Cargo.toml` and open the file:

```toml
tauri-plugin-template = { path = "../../gorfou/backend/plugin", features = ["sqlite"] }
```

```rust
// app/backend/src/data.rs, in open()
use tauri_plugin_template::storage::sqlite::SqliteStorage;
let storage = SqliteStorage::open(&data_dir.join("elements.sqlite")).map_err(|e| e.to_string())?;
```

To choose **PostgreSQL**, enable `features = ["postgres"]` and connect with
`PostgresStorage::connect(&config, &password)`. The `PostgresConfig` (host, port, database, user)
is not secret and lives in your code or settings. The **password never does**: the caller gives it,
for instance from an environment variable, and it is never logged; once Story CPP exists, the
encrypted store holds it. The connection uses **TLS** with the bundled web certificate roots; set
`allow_plain_for_local: true` only for a server on this machine (`localhost`, `127.0.0.1`, `::1`),
any other host is refused. An unreachable server or a refused password is a
`StorageError::Unavailable` and nothing is lost: the data stays where it was.

The PostgreSQL tests run against a disposable server named by `GORFOU_TEST_POSTGRES`
(`host:port:database:user:password`); the CI starts one, and without the variable they are skipped
with a message.

To use another database, give `Database::open` your own `Storage` in `data()` of
`app/backend/src/data.rs`: the contract is tested in `storage/mod.rs`, so run the same `contract`
function over yours.

### Encryption and secrets

Story CPP adds encryption inside `Database`, once, for every implementation: the storage receives
content that is already encrypted. A database can then no longer search or sort inside the
encrypted content, which is why the page filters, sorts and searches the elements it has read, not
in the database. An implementation that needs a secret, such as a server's password, receives it
from the layer that holds it (never from the repository, the build or the logs).

## Search

The search text is a **case-insensitive regular expression** tested against the searched fields:
`^foo-.*-(web|bff)$` or `pay|pricing`. An invalid expression is flagged under the field and shows no
element. `compileSearch(text, fields)` and `searchElements(elements, search)` do it outside the
page.

## The page's header

The page follows the layout of the inspiration applications: the title (`List`, or the preset's
name), then a toolbar of three columns. Left: the search field. Middle: when the application declares
actions, Select all, the count, the action menu and Run. Right, aligned right: the icon buttons **Filter**, **Sort**, **View**, **Reset** (List page
only), then **Save preset** (List page) or **Update preset** and **Delete
preset** (preset pages). Filter, Sort, View, Save preset and Delete preset open a panel under their
button (`PopoverMenu`, which closes on an outside click or Escape and turns its icon to the accent
color while what it sets is in effect). The Filter panel is made of collapsible `FilterGroup`s with
tri-state `TriStateCheckbox`es; these components and the toolbar icons (`listIcons.ts`) are in
`gorfou/frontend/src/list/` and read the theme's colors only. The report of the last action
shows under the toolbar.

## View modes and shown attributes

The page offers a **Grid** (cards) and a **List** (table, one column per shown attribute) layout,
and a **View** menu with one checkbox per attribute; the title is always shown. The definition
decides what is offered, all optional:

```ts
export const list: ListDefinition = {
  structure,
  searchedFields: ['title', 'owner'],
  viewModes: ['grid', 'list'], // the layouts offered; a single one hides the toggle
  defaultView: 'list', // the first one when missing
  viewAttributes: ['owner', 'size', 'created'], // the attributes the menu lets be shown
  defaultVisible: ['owner'] // shown at first; every viewAttributes key when missing
}
```

![The List page as a grid, with the View menu open](./images/list-view-grid.png)

![The same elements as a table showing the Owner and Size attributes](./images/list-view-table.png)

## Filters

The definition's `filters` lists the attribute keys that get a filter group (none when missing, and
the Filter button is then hidden). A **text or boolean** attribute gets a categorical group: every
distinct value the elements have is a tri-state button (unset, included ✓, excluded ✕); within the
group an element passes when it matches at least one included value (if any) and no excluded one. A
**number or date** attribute gets an inclusive range group with an optional Min and Max. Across
groups an element must pass every group with something set; a group with nothing set never excludes
anything. `filterElements(elements, filters, structure)` applies them, after the search and before
the sort; the state is `filters: { owner: { include, exclude }, size: { min, max } }`.

```ts
export const list: ListDefinition = {
  structure,
  searchedFields: ['title'],
  filters: ['owner', 'size', 'created']
}
```

![The Filter popover with two owners included and a minimum size](./images/list-filter.png)

## Selection and actions

The definition's `actions` are `ElementAction`s: `{ key, label, run(elements) }`, where `run`
resolves to an `ActionResult` (`skipped` and `failed`, each a list of `{ id, reason }`; a rejection
fails the whole run). The template ships none; without any, the page offers no selection. With
some, each card and row has a checkbox, there is a Select all / Unselect all button, and, while
elements are selected, the count, a menu of actions and a Run button. The report of the last run
shows under the toolbar. The selection is not part of the address: an element a search or a filter
hides leaves it, and changing the layout or leaving the page clears it.

```ts
const tagAll: ElementAction = {
  key: 'tag',
  label: 'Tag the selection',
  run: async (elements) => ({
    skipped: elements
      .filter((e) => e.values.archived === true)
      .map((e) => ({ id: e.id, reason: 'archived' }))
  })
}
export const list: ListDefinition = { structure, searchedFields: ['title'], actions: [tagAll] }
```

![Two elements selected, with the report of the placeholder action](./images/list-actions.png)

## Presets

A preset is a named copy of the page's whole state (`ListState`), saved through the template's
[storage](./storage.md) as the `presets` collection (`presets.json`). `createListSession(sidebar)`
makes the session the application provides (`useListSession()` reads it): `presets`, `load()`, `save(name,
state)`, `update(id, state)`, `remove(id)`, `configure(id, { showInSidebar, sidebarName })` and
`move(id, -1 | 1)`, and `memory`, the List page's own state. A preset also holds `showInSidebar` (shown
unless `false`), an optional `sidebarName` and its `order`: the sidebar lists the shown presets in that
order, under their sidebar name, and **Settings → Presets** (the template's `presets` settings section)
changes them. A preset's id comes
from its name (`presetId('Ada by size')` is `ada-by-size`), so saving an existing name replaces it.

The isolation rule: the List page (`/list`) keeps its own state while the window is open, and a
preset's page (`/list/presets/:id`) starts from the preset's state, never reads or writes the List
page's, and changes nothing saved until **Update preset**. Every preset is listed in the sidebar's
`presets` group under List. Deleting a preset asks for a confirmation and leads back to `/list`; an
unknown preset's address does too. The buttons: save (List page), reset (List page only), update and
delete (preset pages only).

![The sidebar listing two presets, with the save form open](./images/list-presets-save.png)

![A preset's page, titled with its name](./images/list-presets-page.png)

## Attributes shown as tags

The definition's `tags` turns an attribute into a tag, a small rounded label in the accent color, in
the cards and in the table. For each attribute key it gives a function from the stored value
(possibly missing) to the tag's text, or `null` for no tag; the other attributes keep showing
`Label: value`. This application shows the size as `12.3Mb` and the archived flag as an `archived`
tag only when it is yes:

```ts
export const list: ListDefinition = {
  structure,
  searchedFields: ['title'],
  tags: {
    size: (value) => (typeof value === 'number' ? `${value}Mb` : null),
    archived: (value) => (value === true ? 'archived' : null)
  }
}
```

![The List page's cards, where the size is a tag](./images/list-view-grid.png)

## Pictures and buttons on each element

An attribute of the type `images` (a list of image addresses, validated by the backend as a list of
strings) holds an element's pictures; the first such attribute of the structure is used. An address
can be a URL or a `data:` URI. The mocks of `app/data/mocks.json` name their pictures by file
instead (`"thumbnails": ["images/element-02-1.png"]`): the PNGs are in `app/data/images/`, drawn with the
[icon generator](./icons.md), embedded in every build by `app/backend/build.rs`, and turned into
`data:` URIs when `app/backend/src/data.rs` seeds the database for the first time, so they work
offline. Regenerate them with `node app/scripts/generate-mock-images.mjs` after `make icon-fonts`
(an element absent from the script has no picture). The cards follow the inspiration applications: fixed-width cards (160 px) with a portrait
(2:3) cover on top, then the title on one line, the attributes, the tags and the buttons. One
picture shows alone; several show a left and a right button to see the previous and the next one
(wrapping around) and a counter such as `2/3`. An element without picture renders no image, only an
empty space of the cover's size so that the titles line up; one whose picture can't be loaded shows the
initials of its title. The table shows the first picture
only, as a static small cover (40 px wide, no arrows, no counter) in a first column, and nothing for
an element without picture. An
`images` attribute is offered in the View menu like the other attributes (ticked, the pictures show; unticked, the
cards and the table have none), never shown as text, and never offered in the Sort or Filter panels.

The definition's `itemActions` are `ElementAction`s (see [Selection and actions](#selection-and-actions))
shown as a button each on every card and in the last column of every row. They run on that element
alone and report like the actions on a selection:

```ts
const archive: ElementAction = {
  key: 'archive',
  label: 'Archive',
  run: async (elements) => ({
    skipped: elements
      .filter((e) => e.values.archived === true)
      .map((e) => ({ id: e.id, reason: 'already archived' }))
  })
}
export const list: ListDefinition = { structure, searchedFields: ['title'], itemActions: [archive] }
```

![The List page's cards, with one or several pictures, tags and two buttons each](./images/list-images.png)

## Sort

The Sort menu offers the definition's `sortCriteria` (`title` and/or attribute keys; all of them
when missing) and starts from `defaultSort` (the title ascending when missing). The order is an
array of `{ key, direction }` entries, applied by `sortElements(elements, order, structure)`: a
stable sort where the first entry decides and the next ones break ties, numbers numerically, text
without regard to case, booleans false first, and missing values last whatever the direction.

```ts
export const list: ListDefinition = {
  structure,
  searchedFields: ['title'],
  sortCriteria: ['title', 'size', 'created'],
  defaultSort: [{ key: 'created', direction: 'desc' }] // newest first
}
```

![The List page sorted by owner then by size, with the Sort menu open](./images/list-sort.png)

## The page's state

`useListState(definition)` holds the page's whole state (`search`, `view`, `visible`, `filters`, `sort`) as one reactive
object and reflects it in the address's query string (`#/list?q=pay&view=list&attrs=owner,size&sort=owner:asc,size:desc&filters={…}` (the filters as JSON)): a link restores the page. Every default is left out of the address. A
later feature adds its key to `ListState`, `stateFromQuery` and `stateToQuery`.

```ts
import { useListState } from '@template/frontend'

const state = useListState(definition)
state.search = '^foo' // the address becomes #/list?q=%5Efoo
```

## Testing with your own definition

The page reads its definition by injection, so a test provides any structure:

```ts
import { mount } from '@vue/test-utils'
import { LIST_DEFINITION, type ListDefinition } from '@template/frontend'

const definition: ListDefinition = {
  structure: {
    titleLabel: 'Star',
    attributes: [{ key: 'mag', label: 'Magnitude', type: 'number' }]
  },
  searchedFields: ['title']
}
mount(ListPage, { global: { provide: { [LIST_DEFINITION as symbol]: definition } } })
```
