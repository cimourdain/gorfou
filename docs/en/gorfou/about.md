# The About page

The template provides the About page, with the update check and the changelog. The page names no
application: it takes what it shows from a typed contract, and the application gives it the values.
What users see is in the [About guide page](../guide/usage/features/about.md).

![The About page the template provides, filled in by an application](./images/about-page.png)

## The contract

`AboutPage` requires one prop, `info`, of the type `AboutInfo`; a missing field fails the type check:

```ts
interface AboutInfo {
  name: string // the application's name
  description: string
  icon: string // an image address or a data URL
  repository: string // 'owner/name' on GitHub
  releasesUrl: string
  documentationUrl: string
  author: string
  license: string
}
```

The page shows `getName()` and `getVersion()` of Tauri for the name and the version, so they are never
typed a second time. `aboutFromIdentity(identity, icon)` fills the contract from `app.identity.json` (the
addresses are derived from `repository`); without an icon it draws the identity's emoji. The template's
own `about` entry is that page with the identity and the emoji, so an application that does nothing
has a working About page.

## The application's page

The application's page, `app/frontend/src/pages/AboutPage.vue`, gives the template's page its icon and
may add content in the default slot:

```vue
<script setup lang="ts">
import { AboutPage, aboutFromIdentity } from '@template/frontend'
import identity from '../../../../app.identity.json' with { type: 'json' }
import icon from '../../../resources/app-icon.svg?url'

const info = aboutFromIdentity(identity, icon)
</script>

<template>
  <AboutPage :info="info">
    <p>Thanks to everyone who tested this application.</p>
  </AboutPage>
</template>
```

and `customization.ts` replaces the entry (see [Pages and settings](./pages.md)):

```ts
pages: { replace: { about: { component: AboutPage } } }
```

## Updates

`createUpdateStore(repository)` (provided by the template's application as `useUpdateStore()`) holds the
state the page and the sidebar read: `status`, `latest`, `releases`, `canInstall`, `error`, and the
actions `check`, `install` and `seeRelease`.

The rule that decides what the page offers is one command, `updates_can_install`: it is `true` on a
desktop build that can replace itself, and `false` on Android, with the Windows portable version
(`is_portable`), in a development build, for a Linux build that is not an AppImage in a writable folder
and for a macOS `.app` in a folder that is not writable.

- **Can install:** the check reads the updater's signed manifest (`tauri-plugin-updater`, see
  [Workflows and releases](./workflows.md)); **Update and restart** downloads, verifies the signature,
  installs and restarts through `app_restart`.
- **Cannot:** the check reads the repository's GitHub Releases, and **See the release** opens the page.

Either way, the changelog is the list of the GitHub releases (drafts and pre-releases left out) whose
version is newer than the running one, by semantic version comparison, newest first. A repository whose
releases the application can't read shows the update but no notes. Until the first signed release exists
(see "Desktop auto-update signing" in [Workflows and releases](./workflows.md)) the signed check fails:
it is silent, and **Check for updates** reports it.
