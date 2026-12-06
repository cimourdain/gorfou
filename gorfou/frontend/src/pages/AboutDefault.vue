<script setup lang="ts">
/**
 * The template's own `about` entry: the About page filled in from `app.identity.json`, with the
 * identity's emoji as the icon. An application replaces the entry with its own page, which gives
 * `AboutPage` its icon and may add content (see the "About page" page of Gorfou's documentation).
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import identity from '../../../../app.identity.json' with { type: 'json' }
import { aboutFromIdentity } from '../about'
import AboutPage from './AboutPage.vue'

const info = aboutFromIdentity(identity)
console.debug('[template] Showing the default about page')
</script>

<template>
  <AboutPage :info="info" />
</template>
