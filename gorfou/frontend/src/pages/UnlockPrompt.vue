<script setup lang="ts">
/**
 * The unlock prompt: shown alone, before any page, when a password is set and not entered yet. A
 * correct password unlocks the data for this run; a wrong one says so and allows another try,
 * without limit. A forgotten password can't be recovered.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { ref } from 'vue'
import { useSecurityStore } from '../securityStore'

const security = useSecurityStore()
const password = ref('')
const error = ref('')
const busy = ref(false)

/**
 * Sends the password; on success the shell shows the application, on failure the message shows.
 *
 * @returns a promise settled once the answer is shown.
 * @example
 * await submit()
 */
async function submit(): Promise<void> {
  if (!security || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await security.unlock(password.value)
    password.value = ''
  } catch (reason) {
    console.warn('[template] The password was refused')
    error.value = String(reason)
    password.value = ''
  } finally {
    busy.value = false
  }
}
console.debug('[template] Showing the unlock prompt')
</script>

<template>
  <main class="unlock">
    <form class="unlock-card" @submit.prevent="submit">
      <h1>Enter your password</h1>
      <p>Your data is encrypted. Enter the password to open the application.</p>
      <label>
        Password
        <input v-model="password" type="password" autocomplete="current-password" autofocus />
      </label>
      <p v-if="error" class="unlock-error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="busy || !password">Unlock</button>
    </form>
  </main>
</template>

<style scoped>
.unlock {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
}
.unlock-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: min(24rem, 90vw);
  padding: 1.5rem;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
}
.unlock-card h1 {
  margin: 0;
  font-size: 1.25rem;
}
.unlock-card p {
  margin: 0;
}
.unlock-card label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.unlock-error {
  color: var(--color-accent);
}
</style>
