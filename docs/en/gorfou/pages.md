# Pages and settings sections

The application is built from two lists, its **pages** and its **settings sections**. Each entry
has a stable identifier (`id`: lowercase letters, digits and dashes, starting with a letter), a
`title` and the `component` it shows. The template's lists are in
`gorfou/frontend/src/templateEntries.ts`: the pages `home`, `list`, `settings` and
`about`: `list` shows the application's elements (see [The List page and its data](./list.md)), `settings` is the [Settings shell](#the-settings-shell), `about` stays empty until its own Story fills it in. The template's settings sections are `general`, `presets`, `themes`, `import-export`, `sync`, `notifications`, `background-tasks` and `logs`, empty until their own Story fills them in. Each page has a
[route](#routes).

`app/frontend/src/customization.ts` holds the application's changes to each list. Here it replaces
the component of `home` with the starter screen; a customization can also add and hide entries, as
the [examples](#examples-of-customization) show.

- **`add`**: the repository's entries, shown after the template's, in their order.
- **`hide`**: the identifiers of template entries not to show.
- **`replace`**: by template identifier, the fields that replace the entry's; it keeps its
  identifier and its place.
- **Mistakes fail at start**, with an `AppEntryError` that says what to fix: an identifier to hide
  or replace that the template doesn't have (the message lists the template's), an identifier both
  hidden and replaced, an added identifier already used (a template one points to `replace`), or an
  invalid identifier.

A component reads the resolved lists with `useAppEntries()`: the navigation (Story NAV) and the
Settings sub-navigation (the Settings shell) build their routes and entries from them, so that an added,
hidden or replaced entry needs no change to them.

## Examples of customization

Each example below gives a whole `app/frontend/src/customization.ts` (`app` being the
[application folder](../contributing/architecture.md#application-folder)) and the components it imports, to copy into your
application folder; run `make run-dev` to see it. The window opens on the first page of the list, so what a page
example changes on screen depends on its place, and the sidebar lists every page. The names and figures in the examples are made up.

`app/frontend/src/customization.test.ts` expects the starter screen as the home page: once you
replace or hide it, change those tests to expect your own pages.

### Replace a page

The entry keeps its identifier, `home`, and its place; the fields you give replace its own.

```vue
<!-- app/frontend/src/pages/WelcomePage.vue -->
<script setup lang="ts">
/** The application's home page: a welcome message. Exports the component as the default. */
console.debug('[application] Showing the welcome page')
</script>

<template>
  <main>
    <h1>Welcome to Acme Notes</h1>
    <p>You have 3 notes waiting for review.</p>
  </main>
</template>
```

```ts
// app/frontend/src/customization.ts
/** The application's changes to the template's lists. Exports `customization`. */
import type { AppCustomization } from '@template/frontend'
import WelcomePage from './pages/WelcomePage.vue'

/** Replaces the template's home page. */
export const customization: AppCustomization = {
  pages: {
    replace: { home: { title: 'Welcome', component: WelcomePage } }
  }
}
```

![The window showing the heading "Welcome to Acme Notes" and a line about three notes](./images/customization-replace-page.png)

### Add a page and hide one

An added page comes after the template's, in the order of `add`. Here the template's four pages are
hidden, so the added page is the first one, which the window shows.

```vue
<!-- app/frontend/src/pages/ReportsPage.vue -->
<script setup lang="ts">
/** A page listing made-up monthly reports. Exports the component as the default. */
console.debug('[application] Showing the reports page')
</script>

<template>
  <main>
    <h1>Reports</h1>
    <ul>
      <li>September: 12 notes</li>
      <li>October: 18 notes</li>
      <li>November: 9 notes</li>
    </ul>
  </main>
</template>
```

```ts
// app/frontend/src/customization.ts
/** The application's changes to the template's lists. Exports `customization`. */
import { svgIcon, type AppCustomization } from '@template/frontend'
import ReportsPage from './pages/ReportsPage.vue'

/** A bar chart, drawn in a 24 by 24 square. */
const ReportsIcon = svgIcon('reports', ['M4 19V5', 'M4 19h16', 'M8 15v-4', 'M12 15V8', 'M16 15v-6'])

/** Adds the reports page and hides the template's four pages. */
export const customization: AppCustomization = {
  pages: {
    add: [{ id: 'reports', title: 'Reports', component: ReportsPage, icon: ReportsIcon }],
    hide: ['home', 'list', 'settings', 'about']
  }
}
```

![The window showing the "Reports" heading and three months with their number of notes](./images/customization-add-hide-page.png)

With `add` alone, the list is the template's pages then `reports`, and the window still opens on
`home`, the template's empty page. With every page hidden and none added, the window is empty.

## Routes

Each page has one route, made from the resolved list: `home` is `/` and any other page is `/<id>`, such as `/list`,
`/about` or `/reports`. An addition, a replacement or a hidden page needs no other change: a hidden
page has no route, and an unknown address leads to the first page left, so the application opens
on a page even when `home` is hidden. The router keeps its addresses in the window's hash.
`pagePath(id)` gives a page's address and `createAppRouter(pages, settingsSections)` builds the router, which
`@template/frontend` exports; in a component, link to a page with
`<RouterLink :to="pagePath('list')">`.

The settings page, `/settings`, nests one route per settings section, `/settings/<id>` (such as
`/settings/general`), and redirects to the first section shown, so it opens on General, or on the
first section left when General is hidden.

## The settings shell

The `settings` page shows a sub-navigation of the settings sections, in order, and the section of
the address beside it: its title, then its component. Each section is a route of its own, which the
breadcrumb names with the section's title (`Home / Settings / Themes`). The sections come from the
resolved list, so an application adds, hides or replaces one with `settingsSections` (see below)
with no other change.

![The Settings page: the sub-navigation of the eight sections with General selected, and its empty content](./images/settings-shell.png)

## The sidebar

The sidebar is always visible, beside the page. It is **collapsed by default**: only the icon of
each page shows. It expands, **pushing the page aside** rather than covering it, **while the mouse is over it** (or
while it holds the keyboard's focus), showing the titles, and collapses when the mouse leaves.
Choosing a page doesn't change it. Each page has an `icon`, a component drawing an SVG in the
text's color: `svgIcon(name, paths)` makes one from the paths of a 24 by 24 drawing, as the reports
example above does. A page without an `icon` gets a circle. The title stays the link's tooltip and
its name for screen readers when collapsed.

![The window with the sidebar expanded under the mouse and the page pushed aside: Home and List, then Settings and About at the bottom, each with its icon](./images/sidebar-expanded.png)

The sidebar links to every page of the resolved list, in order, and marks the current one: it
follows `add`, `hide` and `replace` (a replaced `title` is the link's text) with no change.
**Settings and About are fixed at the bottom**, below the other pages, whatever the order. The
template reserves a **Presets** group under List, where the List's presets (Story LPR) will appear;
it shows nothing while it has no item, only while the sidebar is expanded, and is hidden with its
page. A component gives a group its items with `useSidebar()`:

```ts
import { useSidebar } from '@template/frontend'

useSidebar().setItems('presets', [{ id: 'recent', label: 'Recent', to: '/list' }])
```

`setItems` replaces the group's items and fails on an unknown group.

## The menu

The sidebar's entries, their order and their grouping are the application's: they are declared as
`menu` in `app/frontend/src/customization.ts`, by page identifier, the template's or your own.
`top` lists the pages of the main group, in order; `bottom`, optional, those fixed at the bottom of
the sidebar:

```ts
// app/frontend/src/customization.ts
import type { AppCustomization } from '@template/frontend'
import ReportsPage from './pages/ReportsPage.vue'

/** Adds the reports page, and puts it between Home and List in the menu. */
export const customization: AppCustomization = {
  pages: {
    add: [{ id: 'reports', title: 'Reports', component: ReportsPage }]
  },
  menu: { top: ['home', 'reports', 'list'], bottom: ['settings', 'about'] }
}
```

A page the menu doesn't name has its route, and its breadcrumb, but no entry. Without a `menu`, the
sidebar lists every page in order, Settings and About at the bottom. An identifier the application
doesn't have, such as a page you hid, or one named twice, stops the application with an
`AppEntryError` that lists the identifiers it has. Changing the menu never needs a change to
`gorfou/`.

## The breadcrumb

Every page shows a breadcrumb above its content: the pages that lead to it, from Home. Each item
is a link except the last, which is the current page. Home shows `Home`; List shows
`Home / List`; the settings show `Home / Settings / General` (or another section's title), where Home and Settings are links. An
added page shows `Home / <its title>`, with the title you gave it; with `home` hidden, the
breadcrumb starts at the page. Nothing is shown when every page is hidden.

![The window on the Themes settings: the breadcrumb "Home / Settings / Themes", with Home and Settings as links](./images/breadcrumb-settings.png)

A sub-page is the second segment of an address. Its name is the route's `meta.title`, or the
segment with a capital letter (`dark-mode` gives `Dark mode`).

### Add, hide and replace settings sections

`settingsSections` takes the same `add`, `hide` and `replace` as the pages, with the identifiers of
the **template's** sections (`general`, `presets`, `themes`, `import-export`, `sync`,
`notifications`, `background-tasks`, `logs`). The example below adds an Account section, hides Sync
and replaces the title and the component of Logs. The shell's sub-navigation and routes follow, and
`/settings` still opens on the first section shown.

```vue
<!-- app/frontend/src/pages/AccountSection.vue -->
<script setup lang="ts">
/** A settings section showing a made-up account. Exports the component as the default. */
console.debug('[application] Showing the account section')
</script>

<template>
  <p>Signed in as Ada Example (ada@example.com).</p>
</template>
```

```vue
<!-- app/frontend/src/pages/JournalSection.vue -->
<script setup lang="ts">
/** A settings section replacing the logs: a made-up journal. Exports the component as the default. */
console.debug('[application] Showing the journal section')
</script>

<template>
  <p>No entry in the journal yet.</p>
</template>
```

```ts
// app/frontend/src/customization.ts
/** The application's changes to the template's lists. Exports `customization`. */
import type { AppCustomization } from '@template/frontend'
import AccountSection from './pages/AccountSection.vue'
import JournalSection from './pages/JournalSection.vue'

/** Adds a section, hides Sync and replaces Logs. */
export const customization: AppCustomization = {
  settingsSections: {
    add: [{ id: 'account', title: 'Account', component: AccountSection }],
    hide: ['sync'],
    replace: { logs: { title: 'Journal', component: JournalSection } }
  }
}
```

![The Settings page on the Account section: the sub-navigation without Sync, Logs renamed Journal and Account last, with a made-up account](./images/customization-add-settings-section.png)

A mistake stops the application with an `AppEntryError`: for instance
`settingsSections: { hide: ['account'] }` (a section of yours, not the template's) fails with:

```text
AppEntryError: Unknown settings section "account" in "hide": the template's settings section identifiers are "general", "presets", "themes", "import-export", "sync", "notifications", "background-tasks", "logs".
```

To remove or change a section of your own, edit its entry in `add`.
