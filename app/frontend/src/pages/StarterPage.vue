<script setup lang="ts">
/**
 * The starting screen of the Tauri + Vue scaffold, the application's content of the home page: the
 * three logos, and a form that sends a name to the application's `greet` command and shows its
 * reply. Exports the component as the default.
 */
import { ref } from 'vue'
import { greet } from '../commands'
import tauriLogo from '../assets/tauri.svg'
import viteLogo from '../assets/vite.svg'
import vueLogo from '../assets/vue.svg'

const greetMsg = ref('')
const name = ref('')

/**
 * Sends the typed name to the backend and shows its greeting, or the error it answered.
 *
 * @returns a promise settled once the reply is shown.
 * @example
 * await sendGreeting()
 */
async function sendGreeting(): Promise<void> {
  console.info('[application] The user asked for a greeting')
  try {
    greetMsg.value = await greet(name.value)
  } catch (error) {
    console.error('[application] The greet command failed:', error)
    greetMsg.value = `The greeting failed: ${String(error)}`
  }
}
</script>

<template>
  <main class="container">
    <h1>Welcome to Tauri + Vue</h1>

    <div class="row">
      <a href="https://vite.dev" target="_blank">
        <img :src="viteLogo" class="logo vite" alt="Vite logo" />
      </a>
      <a href="https://tauri.app" target="_blank">
        <img :src="tauriLogo" class="logo tauri" alt="Tauri logo" />
      </a>
      <a href="https://vuejs.org/" target="_blank">
        <img :src="vueLogo" class="logo vue" alt="Vue logo" />
      </a>
    </div>
    <p>Click on the Tauri, Vite, and Vue logos to learn more.</p>

    <form class="row" @submit.prevent="sendGreeting">
      <input id="greet-input" v-model="name" placeholder="Enter a name..." />
      <button type="submit">Greet</button>
    </form>
    <p>{{ greetMsg }}</p>
  </main>
</template>

<style scoped>
.logo.vite:hover,
.logo.vue:hover {
  filter: drop-shadow(0 0 2em var(--color-accent));
}
</style>
<style>
.container {
  margin: 0;
  padding-top: 10vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  text-align: center;
}

.logo {
  height: 6em;
  padding: 1.5em;
  will-change: filter;
  transition: 0.75s;
}

.logo.tauri:hover {
  filter: drop-shadow(0 0 2em var(--color-accent));
}

.row {
  display: flex;
  justify-content: center;
}

main a {
  font-weight: 500;
  color: var(--color-accent);
  text-decoration: inherit;
}

h1 {
  text-align: center;
}

input,
button {
  border-radius: 8px;
  border: 1px solid var(--color-border);
  padding: 0.6em 1.2em;
  font-size: 1em;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text);
  background-color: var(--color-background);
  transition: border-color 0.25s;
  outline: none;
}

button {
  cursor: pointer;
}

button:hover,
button:active {
  border-color: var(--color-accent);
}

#greet-input {
  margin-right: 5px;
}
</style>
