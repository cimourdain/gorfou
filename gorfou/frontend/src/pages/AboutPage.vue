<script setup lang="ts">
/**
 * The About page an application builds on. It shows the application's icon, name, description and
 * version, with links to its repository, its releases and its documentation, its author and its
 * license; **Check for updates**; and, once a newer release is known, every release newer than the
 * running version with its notes, and the action the platform allows: **Update and restart** where
 * the application can replace itself, **See the release** elsewhere (Android, the portable Windows
 * version, a development build).
 *
 * What it shows about the application is its `info` prop, whose type requires every field
 * (`AboutInfo`): a missing one fails the type check, and the page names no application. The
 * application's own page gives it the values, may add content in the default slot (shown under the
 * links) and replaces the `about` entry with it (see the "About page" page of Gorfou's
 * documentation). The name and version shown are Tauri's `getName()` and `getVersion()`.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 *
 * @example
 * <AboutPage :info="aboutFromIdentity(identity, iconUrl)"><p>Thanks to…</p></AboutPage>
 */
import { onMounted, ref } from 'vue'
import { getName, getVersion } from '@tauri-apps/api/app'
import { openUrl } from '@tauri-apps/plugin-opener'
import type { AboutInfo } from '../about'
import { useUpdateStore } from '../updateStore'
import { formatTime } from '../tasksFormat'

const props = defineProps<{
  /** What the application tells the page about itself. */
  info: AboutInfo
}>()

const updates = useUpdateStore()
const name = ref(props.info.name)
const version = ref('')

onMounted(async () => {
  try {
    name.value = await getName()
    version.value = await getVersion()
  } catch (reason) {
    console.warn('[template] The name and version are not available:', reason)
  }
})

/**
 * Opens an address in the system browser.
 *
 * @param url - the address.
 * @example
 * await open('https://example.org')
 */
async function open(url: string): Promise<void> {
  try {
    await openUrl(url)
  } catch (reason) {
    console.error('[template] The address could not be opened:', reason)
  }
}
console.debug('[template] Showing the about page')
</script>

<template>
  <main class="about-page">
    <header class="about-header">
      <img class="about-icon" :src="info.icon" alt="" width="72" height="72" />
      <div>
        <h2 class="about-name">{{ name }}</h2>
        <p v-if="version" class="about-version" data-test="version">Version {{ version }}</p>
        <p class="about-description">{{ info.description }}</p>
      </div>
    </header>

    <dl class="about-facts">
      <div>
        <dt>Author</dt>
        <dd>{{ info.author }}</dd>
      </div>
      <div>
        <dt>License</dt>
        <dd>{{ info.license }}</dd>
      </div>
    </dl>
    <ul class="about-links">
      <li>
        <a :href="`https://github.com/${info.repository}`" @click.prevent="open(`https://github.com/${info.repository}`)">Repository</a>
      </li>
      <li><a :href="info.releasesUrl" @click.prevent="open(info.releasesUrl)">Releases</a></li>
      <li><a :href="info.documentationUrl" @click.prevent="open(info.documentationUrl)">Documentation</a></li>
    </ul>

    <slot />

    <section v-if="updates" class="about-updates" aria-labelledby="about-updates-title">
      <h3 id="about-updates-title">Updates</h3>
      <div class="about-actions">
        <button
          type="button"
          class="about-button"
          :disabled="updates.status.value === 'checking' || updates.status.value === 'installing'"
          @click="updates.check(false)"
        >
          Check for updates
        </button>
        <template v-if="updates.latest.value">
          <button
            v-if="updates.canInstall.value"
            type="button"
            class="about-button about-primary"
            :disabled="updates.status.value === 'installing'"
            @click="updates.install()"
          >
            Update and restart
          </button>
          <button v-else type="button" class="about-button about-primary" @click="updates.seeRelease()">
            See the release
          </button>
        </template>
      </div>
      <p v-if="updates.status.value === 'checking'" class="about-status" role="status">Checking…</p>
      <p v-else-if="updates.status.value === 'installing'" class="about-status" role="status">
        Downloading and installing the update…
      </p>
      <p v-else-if="updates.status.value === 'error'" class="about-error" role="alert" data-test="update-error">
        The update could not be checked: {{ updates.error.value }}
      </p>
      <p v-else-if="updates.latest.value" class="about-status" role="status" data-test="update-available">
        Version {{ updates.latest.value.version }} is available.
      </p>
      <p v-else-if="updates.status.value === 'current'" class="about-status" role="status" data-test="up-to-date">
        You have the latest version.
      </p>
      <p v-if="updates.checkedAt.value" class="about-hint">Last checked {{ formatTime(updates.checkedAt.value) }}.</p>

      <template v-if="updates.releases.value.length">
        <h4>What changed since version {{ updates.version.value }}</h4>
        <article v-for="release in updates.releases.value" :key="release.version" class="about-release" data-test="release">
          <h5>
            <a :href="release.url" @click.prevent="updates.seeRelease(release)">Version {{ release.version }}</a>
            <span v-if="release.date" class="about-hint"> — {{ release.date.slice(0, 10) }}</span>
          </h5>
          <pre v-if="release.notes" class="about-notes">{{ release.notes }}</pre>
          <p v-else class="about-hint">No notes were published for this release.</p>
        </article>
      </template>
    </section>
  </main>
</template>

<style scoped>
.about-page {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 24px;
}
.about-header {
  display: flex;
  align-items: center;
  gap: 16px;
}
.about-icon {
  flex: none;
  border-radius: 12px;
}
.about-name,
.about-version,
.about-description {
  margin: 0;
}
.about-version,
.about-hint {
  color: var(--color-text-muted);
  font-size: 13px;
}
.about-facts {
  display: flex;
  gap: 32px;
  margin: 0;
}
.about-facts dt {
  color: var(--color-text-muted);
  font-size: 13px;
}
.about-facts dd {
  margin: 0;
}
.about-links {
  display: flex;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}
a {
  color: var(--color-accent);
}
.about-updates {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  max-width: 720px;
}
.about-updates h3,
.about-updates h4,
.about-updates h5,
.about-updates p {
  margin: 0;
}
.about-actions {
  display: flex;
  gap: 8px;
}
.about-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
}
.about-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.about-button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
.about-primary {
  border-color: var(--color-accent);
}
.about-error {
  color: var(--color-accent);
}
.about-release {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
}
.about-notes {
  margin: 4px 0 0;
  font-family: inherit;
  font-size: 13px;
  white-space: pre-wrap;
}
</style>
