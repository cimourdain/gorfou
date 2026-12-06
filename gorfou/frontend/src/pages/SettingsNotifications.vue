<script setup lang="ts">
/**
 * The Settings → Notifications section: one "Send a test notification" button. It checks the
 * operating system's notification permission, asks for it when it was not decided yet, then shows
 * a native notification titled "<app name> — Test notification" with a dummy text, and says
 * whether it was sent. A denied permission is explained instead of silently doing nothing. It is a
 * placeholder an application extends with its own notification settings.
 *
 * On Windows, notifications are only shown for an **installed** application, not for a development
 * or local run (a limitation of the notification plugin).
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { ref } from 'vue'
import {
  isPermissionGranted,
  requestPermission,
  sendNotification
} from '@tauri-apps/plugin-notification'
import identity from '../../../../app.identity.json' with { type: 'json' }

const note = ref('')
const error = ref('')
const denied = ref(false)
const busy = ref(false)

/**
 * Sends the test notification, after the permission flow: granted at once, asked when undecided,
 * explained when denied.
 *
 * @returns a promise settled once the outcome is shown.
 * @example
 * await sendTest()
 */
async function sendTest(): Promise<void> {
  busy.value = true
  note.value = ''
  error.value = ''
  denied.value = false
  try {
    let granted = await isPermissionGranted()
    if (!granted) {
      console.info('[template] Asking for the notification permission')
      granted = (await requestPermission()) === 'granted'
    }
    if (!granted) {
      console.warn('[template] The notification permission was denied')
      denied.value = true
      return
    }
    sendNotification({
      title: `${identity.name} — Test notification`,
      body: 'This is a dummy notification.'
    })
    console.info('[template] A test notification was sent')
    note.value = 'The test notification was sent.'
  } catch (reason) {
    console.error('[template] The notification could not be sent:', reason)
    error.value = `The notification could not be sent: ${String(reason)}`
  } finally {
    busy.value = false
  }
}
console.debug('[template] Showing the notification settings')
</script>

<template>
  <div class="settings-notifications">
    <button type="button" class="notification-button" :disabled="busy" @click="sendTest">
      Send a test notification
    </button>
    <p v-if="note" class="notification-note" role="status">{{ note }}</p>
    <p v-if="denied" class="notification-error" role="alert">
      The notification was not sent: the permission was denied. Allow notifications for
      {{ identity.name }} in your system's settings, then try again.
    </p>
    <p v-if="error" class="notification-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.settings-notifications {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.settings-notifications p {
  margin: 0;
}
.notification-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-text);
  cursor: pointer;
}
.notification-button:hover:not(:disabled) {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.notification-button:disabled {
  color: var(--color-text-muted);
  cursor: default;
}
.notification-error {
  color: var(--color-accent);
}
</style>
