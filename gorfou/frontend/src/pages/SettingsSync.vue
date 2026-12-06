<script setup lang="ts">
/**
 * The Settings → Sync section: keeps the application's presets, custom themes and data in step with
 * a remote copy, a file in the same format as Import/Export. The page
 *
 * - chooses a destination among the ones the application offers (SFTP, FTP/FTPS, Google Drive) and
 *   asks for what it needs: a server, a user, a password or a key file, a path; for Google Drive,
 *   a sign-in in the browser;
 * - says what is synchronized, and warns that an unprotected remote file is readable by whoever can
 *   read the server or the Drive, offering to protect it with a password of its own;
 * - tests the connection (an SFTP server's key is shown to be confirmed once; a changed one is
 *   refused), syncs on demand, pauses the automatic sync and shows the last result;
 * - lists the versions a merge set aside (the older side of an item changed on both sides, or an
 *   item deleted on one side and changed later on the other) and restores or forgets them.
 *
 * Passwords are written here but never read back: the page only knows whether one is set.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the component
 * as the default.
 */
import { computed, ref, watch } from 'vue'
import { openUrl } from '@tauri-apps/plugin-opener'
import {
  syncDiscard,
  syncGoogleSignIn,
  syncGoogleSignOut,
  syncNow,
  syncRestore,
  syncSecretsSet,
  syncSettingsSet,
  syncTest,
  syncTrustHost,
  type SyncSettings,
  type SyncTestResult
} from '../commands'
import { useSyncStore } from '../syncStore'
import { formatTime } from '../tasksFormat'

const store = useSyncStore()
const status = computed(() => store?.status.value ?? null)
const form = ref<SyncSettings | null>(null)
const password = ref('')
const passphrase = ref('')
const filePassword = ref('')
const busy = ref('')
const note = ref('')
const error = ref('')
const test = ref<SyncTestResult | null>(null)

/** The form starts from the saved settings, once. */
watch(
  status,
  (next) => {
    if (next && !form.value) form.value = JSON.parse(JSON.stringify(next.settings)) as SyncSettings
  },
  { immediate: true }
)

const destination = computed(() => form.value?.destination ?? '')
const isServer = computed(() => destination.value === 'sftp' || destination.value === 'ftp')
const protectedFile = computed(() => !!form.value?.protect)

/**
 * Saves the settings and the secrets typed.
 *
 * @returns `true` when everything was saved, `false` when a message explains why not.
 * @example
 * if (await save()) await syncNow()
 */
async function save(): Promise<boolean> {
  if (!form.value) return false
  error.value = ''
  try {
    await syncSettingsSet({ ...form.value, destination: form.value.destination || null })
    const secrets: { password?: string; keyPassphrase?: string; filePassword?: string } = {}
    if (password.value) secrets.password = password.value
    if (passphrase.value) secrets.keyPassphrase = passphrase.value
    if (filePassword.value) secrets.filePassword = filePassword.value
    if (Object.keys(secrets).length) await syncSecretsSet(secrets)
    password.value = ''
    passphrase.value = ''
    filePassword.value = ''
    await store?.refresh()
    console.info('[template] The sync settings were saved')
    return true
  } catch (reason) {
    console.error('[template] The sync settings could not be saved:', reason)
    error.value = String(reason)
    return false
  }
}

/**
 * Runs an action with the busy state and the errors shown.
 *
 * @param name - what is being done, shown on the button.
 * @param action - what to do.
 * @example
 * await run('Saving…', save)
 */
async function run(name: string, action: () => Promise<void>): Promise<void> {
  busy.value = name
  note.value = ''
  error.value = ''
  try {
    await action()
  } catch (reason) {
    console.error('[template] A sync action failed:', reason)
    error.value = String(reason)
  } finally {
    busy.value = ''
  }
}

/** Saves the settings. */
const onSave = () =>
  run('Saving…', async () => {
    if (await save()) note.value = 'The sync settings were saved.'
  })

/** Saves, then tests the connection. */
const onTest = () =>
  run('Testing…', async () => {
    test.value = null
    if (!(await save())) return
    test.value = await syncTest()
  })

/** Confirms the server's key, then tests again. */
const onTrust = () =>
  run('Confirming…', async () => {
    const key = test.value?.hostKey
    if (!key) return
    await syncTrustHost(key.fingerprint)
    test.value = await syncTest()
  })

/** Saves, then syncs. */
const onSync = () =>
  run('Syncing…', async () => {
    test.value = null
    if (!(await save())) return
    const outcome = await syncNow()
    note.value = outcome.message
    await store?.refresh()
  })

/** Starts the Google sign-in in the system browser. */
const onSignIn = () =>
  run('Waiting for Google…', async () => {
    if (!(await save())) return
    const url = await syncGoogleSignIn()
    await openUrl(url)
    note.value = 'Finish the sign-in in your browser, then come back here.'
  })

/** Forgets the Google access. */
const onSignOut = () =>
  run('Signing out…', async () => {
    await syncGoogleSignOut()
    await store?.refresh()
  })

/** Forgets a password or a passphrase. */
const forget = (field: 'password' | 'keyPassphrase' | 'filePassword') =>
  run('Forgetting…', async () => {
    await syncSecretsSet({ [field]: '' })
    await store?.refresh()
  })

/** Saves the pause. */
const onPause = () =>
  run('Saving…', async () => {
    await save()
  })

/**
 * Restores or forgets a version set aside.
 *
 * @param index - its place in the list.
 * @param restore - `true` to restore it, `false` to forget it.
 * @example
 * await onAside(0, true)
 */
const onAside = (index: number, restore: boolean) =>
  run(restore ? 'Restoring…' : 'Forgetting…', async () => {
    await (restore ? syncRestore(index) : syncDiscard(index))
    note.value = restore ? 'The version was restored. It will be synced next time.' : 'The version was forgotten.'
    await store?.refresh()
  })

/**
 * Names a kind of data as the page shows it.
 *
 * @param kind - "presets", "customThemes" or "data".
 * @returns a label.
 * @example
 * kindLabel('customThemes') // 'Theme'
 */
function kindLabel(kind: string): string {
  return { presets: 'Preset', customThemes: 'Theme', data: 'Element' }[kind] ?? kind
}
console.debug('[template] Showing the sync settings')
</script>

<template>
  <div class="settings-sync">
    <p v-if="!status" class="sync-empty" role="status">
      This application offers no sync, or its data is still locked.
    </p>
    <template v-else-if="form">
      <section class="sync-block">
        <h4>What is synchronized</h4>
        <p class="sync-hint">
          The List presets, the custom themes and the application's data, merged item by item with a
          copy kept in the destination below. The theme in use and the background task schedules stay
          on each computer.
        </p>
      </section>

      <section class="sync-block" aria-labelledby="sync-destination">
        <h4 id="sync-destination">Destination</h4>
        <label class="sync-field">
          Where to keep the copy
          <select v-model="form.destination" data-test="destination">
            <option :value="null">None (sync is off)</option>
            <option v-for="d in status.destinations" :key="d.id" :value="d.id">{{ d.label }}</option>
          </select>
        </label>

        <div v-if="isServer" class="sync-grid">
          <label class="sync-field">
            Server
            <input v-model="form.host" type="text" placeholder="sync.example.org" autocomplete="off" />
          </label>
          <label class="sync-field sync-narrow">
            Port
            <input v-model.number="form.port" type="number" min="0" max="65535" placeholder="default" />
          </label>
          <label class="sync-field">
            User name
            <input v-model="form.username" type="text" autocomplete="off" />
          </label>
          <label class="sync-field">
            Remote file
            <input v-model="form.path" type="text" :placeholder="status.fileName" autocomplete="off" />
          </label>
        </div>

        <template v-if="destination === 'sftp'">
          <label class="sync-field sync-narrow">
            Sign in with
            <select v-model="form.auth">
              <option value="password">A password</option>
              <option value="key">A key file</option>
            </select>
          </label>
          <template v-if="form.auth === 'key'">
            <label class="sync-field">
              Private key file
              <input v-model="form.keyPath" type="text" placeholder="/home/ada/.ssh/id_ed25519" />
            </label>
            <label class="sync-field">
              Key passphrase (if it has one)
              <input
v-model="passphrase" type="password" autocomplete="off"
                :placeholder="status.hasKeyPassphrase ? 'Set — leave empty to keep it' : ''" />
            </label>
            <button v-if="status.hasKeyPassphrase" type="button" class="sync-link" @click="forget('keyPassphrase')">
              Forget the passphrase
            </button>
          </template>
          <template v-else>
            <label class="sync-field">
              Password
              <input
v-model="password" type="password" autocomplete="off"
                :placeholder="status.hasPassword ? 'Set — leave empty to keep it' : ''" />
            </label>
            <button v-if="status.hasPassword" type="button" class="sync-link" @click="forget('password')">
              Forget the password
            </button>
          </template>
        </template>

        <template v-if="destination === 'ftp'">
          <label class="sync-field">
            Password
            <input
v-model="password" type="password" autocomplete="off"
              :placeholder="status.hasPassword ? 'Set — leave empty to keep it' : ''" />
          </label>
          <button v-if="status.hasPassword" type="button" class="sync-link" @click="forget('password')">
            Forget the password
          </button>
          <label class="sync-check">
            <input v-model="form.ftpTls" type="checkbox" data-test="ftp-tls" />
            Encrypt the connection (FTPS)
          </label>
          <div v-if="!form.ftpTls" class="sync-warning" role="note" data-test="ftp-warning">
            <p>
              <strong>Warning:</strong> without encryption, your password and your data travel
              readable on the network. Use this only on a network you trust.
            </p>
          </div>
        </template>

        <template v-if="destination === 'drive'">
          <p v-if="status.hasGoogleAccess" class="sync-status">
            Signed in to Google. Only the files this application creates in your Drive can be read.
          </p>
          <p v-else class="sync-status">Not signed in to Google.</p>
          <div class="sync-actions">
            <button v-if="!status.hasGoogleAccess" type="button" class="sync-button" :disabled="!!busy" @click="onSignIn">
              Sign in to Google
            </button>
            <button v-else type="button" class="sync-button" :disabled="!!busy" @click="onSignOut">
              Sign out
            </button>
          </div>
          <label class="sync-field">
            File name in your Drive
            <input v-model="form.path" type="text" :placeholder="status.fileName" autocomplete="off" />
          </label>
        </template>

        <p v-if="destination" class="sync-hint" data-test="secrets-storage">
          {{
            status.secretsEncrypted
              ? 'The passwords and the access are stored encrypted with your password.'
              : 'Without an application password (Settings → General), the passwords and the access are stored in the data folder, readable by anyone who can read it.'
          }}
        </p>
      </section>

      <section v-if="destination" class="sync-block" aria-labelledby="sync-protect">
        <h4 id="sync-protect">Protect the remote file</h4>
        <label class="sync-check">
          <input v-model="form.protect" type="checkbox" data-test="protect" />
          Protect the remote file with a password
        </label>
        <div v-if="!protectedFile" class="sync-warning" role="note" data-test="unprotected-warning">
          <p>
            <strong>Warning:</strong> the remote file is not protected: whoever can read the server or
            the Drive can read your data. A password makes the file unreadable without it.
          </p>
        </div>
        <template v-else>
          <label class="sync-field">
            File password (at least 8 characters)
            <input
v-model="filePassword" type="password" autocomplete="new-password"
              :placeholder="status.hasFilePassword ? 'Set — leave empty to keep it' : ''" />
          </label>
          <p class="sync-hint">
            Every computer that syncs needs the same password. It cannot be recovered: if you forget
            it, the remote copy is lost (your local data is not).
          </p>
        </template>
      </section>

      <section v-if="destination" class="sync-block">
        <div class="sync-actions">
          <button type="button" class="sync-button" :disabled="!!busy" @click="onSave">Save</button>
          <button type="button" class="sync-button" :disabled="!!busy" @click="onTest">Test the connection</button>
          <button type="button" class="sync-button sync-primary" :disabled="!!busy || status.running" @click="onSync">
            Sync now
          </button>
        </div>
        <label v-if="status.automatic" class="sync-check">
          <input v-model="form.paused" type="checkbox" data-test="paused" @change="onPause" />
          Pause the automatic sync (at start, at exit and on its schedule)
        </label>
        <p v-if="busy" class="sync-status" role="status">{{ busy }}</p>
        <p v-if="note" class="sync-status" role="status">{{ note }}</p>
        <p v-if="error" class="sync-error" role="alert">{{ error }}</p>

        <div v-if="test" class="sync-test" :data-ok="test.ok" role="status" data-test="test-result">
          <p>{{ test.message }}</p>
          <template v-if="test.hostKey">
            <p class="sync-fingerprint" data-test="fingerprint">{{ test.hostKey.fingerprint }}</p>
            <p v-if="test.hostKey.changed" class="sync-error" role="alert">
              If you did not change the server, do not continue: nothing was sent.
            </p>
            <button type="button" class="sync-button" :disabled="!!busy" @click="onTrust">
              {{ test.hostKey.changed ? 'Trust the new key' : 'Trust this server' }}
            </button>
          </template>
        </div>
      </section>

      <section class="sync-block" aria-labelledby="sync-last">
        <h4 id="sync-last">Last sync</h4>
        <p v-if="!status.last" class="sync-hint">Nothing was synced yet.</p>
        <p v-else :class="status.last.ok ? 'sync-status' : 'sync-error'" data-test="last">
          {{ formatTime(status.last.at) }} — {{ status.last.ok ? 'Worked' : 'Failed' }}: {{ status.last.message }}
        </p>
        <p v-if="status.backups" class="sync-hint">
          {{ status.backups === 1 ? 'A copy' : `${status.backups} copies` }} of your local data {{ status.backups === 1 ? 'is' : 'are' }} kept from before a sync changed it.
        </p>
      </section>

      <section v-if="status.setAside.length" class="sync-block" aria-labelledby="sync-aside">
        <h4 id="sync-aside">Versions set aside</h4>
        <p class="sync-hint">
          When an item changed on two computers, the newest change was kept and the other version is
          listed here.
        </p>
        <ul class="sync-aside">
          <li v-for="item in status.setAside" :key="item.index" data-test="aside">
            <span class="sync-aside-text">
              <strong>{{ kindLabel(item.kind) }} “{{ item.label }}”</strong>
              — the {{ item.side }} version, {{ formatTime(item.when) }}. {{ item.reason }}
            </span>
            <button type="button" class="sync-button" :disabled="!!busy" @click="onAside(item.index, true)">Restore</button>
            <button type="button" class="sync-button" :disabled="!!busy" @click="onAside(item.index, false)">Forget</button>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.settings-sync {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sync-block {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.sync-block h4 {
  margin: 0;
}
.sync-block p {
  margin: 0;
}
.sync-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.sync-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.sync-narrow {
  width: 110px;
}
.sync-check {
  display: flex;
  align-items: center;
  gap: 6px;
}
.sync-hint,
.sync-empty {
  color: var(--color-text-muted);
  font-size: 13px;
}
.sync-status {
  color: var(--color-text);
}
.sync-error {
  color: var(--color-accent);
}
.sync-warning {
  padding: 8px 12px;
  border: 1px solid var(--color-accent);
  border-left-width: 4px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--color-accent) 15%, var(--color-surface));
}
.sync-warning p {
  font-weight: 700;
}
.sync-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.sync-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
}
.sync-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.sync-button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
.sync-primary {
  border-color: var(--color-accent);
}
.sync-link {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-accent);
  cursor: pointer;
  text-decoration: underline;
}
.sync-test {
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
}
.sync-test[data-ok='true'] {
  border-color: var(--color-accent);
}
.sync-fingerprint {
  font-family: monospace;
  word-break: break-all;
}
.sync-aside {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.sync-aside li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.sync-aside-text {
  flex: 1 1 320px;
}
</style>
