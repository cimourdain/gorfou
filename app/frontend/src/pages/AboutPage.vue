<script setup lang="ts">
/**
 * The application's About page: the template's `AboutPage` given this application's values, which
 * come from `app.identity.json` (none is typed a second time), and its icon, with a paragraph of the
 * application's own under the links. It replaces the template's `about` entry (see
 * `customization.ts`). Exports the component as the default.
 */
import { AboutPage, aboutFromIdentity } from '@template/frontend'
import identity from '../../../../app.identity.json' with { type: 'json' }
import icon from '../../../resources/app-icon.svg?url'

const info = aboutFromIdentity(identity, icon)
console.debug('[application] Showing the about page')
</script>

<template>
  <AboutPage :info="info">
    <p>Built from the Gorfou template: a Tauri 2 and Vue 3 starting point for desktop and mobile applications.</p>
  </AboutPage>
</template>
