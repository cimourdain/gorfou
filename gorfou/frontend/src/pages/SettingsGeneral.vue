<script setup lang="ts">
/**
 * The Settings → General section: **Data folder** shows where the application keeps its data and
 * whether it is encrypted, with a button opening the folder; "Change folder…" picks another one,
 * and "Restart and move my data" restarts the application, which copies the data there, checks the
 * copy and switches to it (a folder already holding data is used as it is, never overwritten); the
 * former folder stays until "Delete the old folder…" is confirmed. **Password** encrypts everything
 * the application persists: the warning that it can't be recovered is shown before it is set, and
 * changing or removing it asks for the current one.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref } from 'vue'
import { open } from '@tauri-apps/plugin-dialog'
import {
  appRestart,
  dataFolder,
  dataFolderDeletePrevious,
  dataFolderOpen,
  dataFolderRequestMove,
  securityChangePassword,
  securityRemovePassword,
  securitySetPassword,
  type DataFolderInfo
} from '../commands'
import { useSecurityStore } from '../securityStore'

const security = useSecurityStore()
const info = ref<DataFolderInfo | null>(null)
const chosen = ref('')
const folderError = ref('')
const folderNote = ref('')
const confirmingDelete = ref(false)

const password = ref('')
const confirmation = ref('')
const current = ref('')
const passwordError = ref('')
const passwordNote = ref('')
const busy = ref(false)

/** A password is set: the data is encrypted. */
const encrypted = computed(() => security?.enabled.value === true)

/**
 * Reads the data folder and the protection's status.
 *
 * @returns a promise settled once both are shown.
 * @example
 * await load()
 */
async function load(): Promise<void> {
  console.debug('[template] Loading the general settings')
  try {
    info.value = await dataFolder()
    if (info.value.error) folderError.value = `The data was not moved: ${info.value.error}`
  } catch (error) {
    console.error('[template] The data folder is not available:', error)
    folderError.value = `The data folder is not available: ${String(error)}`
  }
  await security?.refresh()
}

/**
 * Asks for a folder with the system's dialog.
 *
 * @returns a promise settled once the choice is shown.
 * @example
 * await chooseFolder()
 */
async function chooseFolder(): Promise<void> {
  console.info('[template] The user is choosing a new data folder')
  folderError.value = ''
  try {
    const picked = await open({ directory: true, multiple: false })
    if (typeof picked === 'string') chosen.value = picked
  } catch (error) {
    console.error('[template] The folder dialog failed:', error)
    folderError.value = `The folder could not be chosen: ${String(error)}`
  }
}

/**
 * Records the wish to move the data and restarts the application, which moves it.
 *
 * @returns a promise settled once the restart was asked, or the failure is shown.
 * @example
 * await moveData()
 */
async function moveData(): Promise<void> {
  console.info('[template] The user asked to move the data')
  folderError.value = ''
  try {
    await dataFolderRequestMove(chosen.value)
    await appRestart()
  } catch (error) {
    console.error('[template] The move could not be requested:', error)
    folderError.value = `The data was not moved: ${String(error)}`
  }
}

/**
 * Deletes the former folder, after the confirmation.
 *
 * @returns a promise settled once it is deleted or the failure is shown.
 * @example
 * await deleteOldFolder()
 */
async function deleteOldFolder(): Promise<void> {
  console.info('[template] The user confirmed deleting the former data folder')
  try {
    await dataFolderDeletePrevious()
    confirmingDelete.value = false
    folderNote.value = 'The old folder was deleted.'
    info.value = await dataFolder()
  } catch (error) {
    console.error('[template] The former folder could not be deleted:', error)
    folderError.value = `The old folder was not deleted: ${String(error)}`
  }
}

/**
 * Opens the data folder in the file manager.
 *
 * @returns a promise settled once it was asked.
 * @example
 * await openFolder()
 */
async function openFolder(): Promise<void> {
  try {
    await dataFolderOpen()
  } catch (error) {
    console.error('[template] The data folder could not be opened:', error)
    folderError.value = `The folder could not be opened: ${String(error)}`
  }
}

/**
 * Runs a password change, showing its failure and refreshing the status after it.
 *
 * @param action - the command to run.
 * @param done - what to say when it worked.
 * @returns a promise settled once the outcome is shown.
 * @example
 * await run(() => securitySetPassword('a long password'), 'The password is set.')
 */
async function run(action: () => Promise<void>, done: string): Promise<void> {
  busy.value = true
  passwordError.value = ''
  passwordNote.value = ''
  try {
    await action()
    password.value = ''
    confirmation.value = ''
    current.value = ''
    passwordNote.value = done
    await security?.refresh()
  } catch (error) {
    console.warn('[template] The password change was refused')
    passwordError.value = String(error)
  } finally {
    busy.value = false
  }
}

/** Sets the first password, once the confirmation matches. */
function setPassword(): Promise<void> {
  console.info('[template] The user asked to set a password')
  if (password.value !== confirmation.value) {
    passwordError.value = 'The two passwords differ: nothing was changed.'
    return Promise.resolve()
  }
  return run(() => securitySetPassword(password.value), 'The password is set: your data is encrypted.')
}

/** Changes the password, once the confirmation matches. */
function changePassword(): Promise<void> {
  console.info('[template] The user asked to change the password')
  if (password.value !== confirmation.value) {
    passwordError.value = 'The two passwords differ: nothing was changed.'
    return Promise.resolve()
  }
  return run(
    () => securityChangePassword(current.value, password.value),
    'The password was changed.'
  )
}

/** Removes the password, decrypting the data. */
function removePassword(): Promise<void> {
  console.info('[template] The user asked to remove the password')
  return run(() => securityRemovePassword(current.value), 'The password was removed: your data is no longer encrypted.')
}

onMounted(load)
</script>

<template>
  <div class="settings-general">
    <section class="general-block" aria-labelledby="general-folder">
      <h4 id="general-folder">Data folder</h4>
      <p class="general-path" data-test="data-path">{{ info?.path ?? '…' }}</p>
      <p class="general-status" data-test="encryption-status">
        {{
          encrypted
            ? 'Encrypted: the data in this folder is unreadable without the password. File names, identifiers and dates stay readable.'
            : 'Not encrypted: the data in this folder is readable by anyone who can open it.'
        }}
      </p>
      <div class="general-actions">
        <button type="button" class="general-button" @click="openFolder">Open the folder</button>
        <button type="button" class="general-button" @click="chooseFolder">Change folder…</button>
      </div>
      <template v-if="chosen">
        <p class="general-hint">
          New folder: <strong>{{ chosen }}</strong
          >. The application restarts, copies the data there and checks the copy. A folder that
          already holds data is used as it is, nothing is overwritten.
        </p>
        <button type="button" class="general-button" @click="moveData">
          Restart and move my data
        </button>
      </template>
      <template v-if="info?.previous">
        <p class="general-hint">The data was moved. The old folder is kept at {{ info.previous }}.</p>
        <button v-if="!confirmingDelete" type="button" class="general-button" @click="confirmingDelete = true">
          Delete the old folder…
        </button>
        <div v-else class="general-actions" role="alertdialog" aria-label="Delete the old folder">
          <span>Delete the old folder and its data for good?</span>
          <button type="button" class="general-button" @click="deleteOldFolder">Delete</button>
          <button type="button" class="general-button" @click="confirmingDelete = false">Cancel</button>
        </div>
      </template>
      <p v-if="folderNote" class="general-note">{{ folderNote }}</p>
      <p v-if="folderError" class="general-error" role="alert">{{ folderError }}</p>
    </section>

    <section class="general-block" aria-labelledby="general-password">
      <h4 id="general-password">Password</h4>
      <div class="general-warning" role="note">
        <svg class="general-warning-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 2 21h20L12 3Z" />
          <path d="M12 10v5M12 18v.5" />
        </svg>
        <p>
          <strong>Warning:</strong> This password cannot be recovered. If you forget it, your
          encrypted data is permanently lost.
        </p>
      </div>
      <form v-if="!encrypted" class="general-form" @submit.prevent="setPassword">
        <label>New password<input v-model="password" type="password" autocomplete="new-password" /></label>
        <label>Confirm the password<input v-model="confirmation" type="password" autocomplete="new-password" /></label>
        <button type="submit" class="general-button" :disabled="busy || !password">Set a password</button>
      </form>
      <template v-else>
        <form class="general-form" @submit.prevent="changePassword">
          <label>Current password<input v-model="current" type="password" autocomplete="current-password" /></label>
          <label>New password<input v-model="password" type="password" autocomplete="new-password" /></label>
          <label>Confirm the new password<input v-model="confirmation" type="password" autocomplete="new-password" /></label>
          <button type="submit" class="general-button" :disabled="busy || !current || !password">Change the password</button>
        </form>
        <form class="general-form" @submit.prevent="removePassword">
          <p class="general-hint">Removing the password decrypts your data. Enter the current password above.</p>
          <button type="submit" class="general-button" :disabled="busy || !current">Remove the password</button>
        </form>
      </template>
      <p v-if="passwordNote" class="general-note">{{ passwordNote }}</p>
      <p v-if="passwordError" class="general-error" role="alert">{{ passwordError }}</p>
    </section>
  </div>
</template>

<style scoped>
.settings-general {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.general-block {
  display: flex;
  flex: 1 1 320px;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.general-block h4 {
  margin: 0;
}
.general-block p {
  margin: 0;
}
.general-path {
  padding: 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  font-family: monospace;
  overflow-wrap: anywhere;
}
.general-status,
.general-hint {
  color: var(--color-text-muted);
  font-size: 13px;
}
.general-warning {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 12px;
  border: 1px solid var(--color-accent);
  border-left-width: 4px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--color-accent) 15%, var(--color-surface));
}
.general-warning p {
  font-weight: 700;
}
.general-warning-icon {
  flex: none;
  width: 20px;
  height: 20px;
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.general-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.general-form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.general-form label {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.general-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.general-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.general-button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
.general-error {
  color: var(--color-accent);
}
</style>
