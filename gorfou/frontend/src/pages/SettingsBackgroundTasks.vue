<script setup lang="ts">
/**
 * The Settings → Background Tasks section: the tasks the application declares (name, description
 * and a link to the task's own page), then three tabs, each tagged with its count: **Queued** (the
 * running task, with its current step updated live, and the ones waiting behind it, in order),
 * **Planned** (every saved schedule, across the tasks) and **History** (every past run, newest
 * first, with how many days it is kept for and "Purge now"). Tasks run one at a time.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { tasksPurge, tasksRetentionSet } from '../commands'
import { useTasksStore } from '../tasksStore'
import TaskRunList from './TaskRunList.vue'
import TaskScheduleList from './TaskScheduleList.vue'

const tasks = useTasksStore()
const tab = ref<'queued' | 'planned' | 'history'>('queued')
const days = ref(5)
const error = ref('')

const snapshot = computed(() => tasks?.snapshot.value ?? null)
const labels = computed(() =>
  Object.fromEntries((snapshot.value?.tasks ?? []).map((t) => [t.key, t.label]))
)
/** The running task, then the ones waiting. */
const active = computed(() =>
  snapshot.value ? [...(snapshot.value.running ? [snapshot.value.running] : []), ...snapshot.value.queued] : []
)

/**
 * Saves the number of days the history is kept for.
 *
 * @returns a promise settled once it is saved or the reason is shown.
 * @example
 * await saveRetention()
 */
async function saveRetention(): Promise<void> {
  error.value = ''
  try {
    await tasksRetentionSet(days.value)
    console.info('[template] The user changed the history retention')
    await tasks?.refresh()
  } catch (reason) {
    error.value = String(reason)
  }
}

/**
 * Removes every past run.
 *
 * @returns a promise settled once they are removed or the reason is shown.
 * @example
 * await purge()
 */
async function purge(): Promise<void> {
  error.value = ''
  try {
    await tasksPurge()
    console.info('[template] The user purged the task history')
    await tasks?.refresh()
  } catch (reason) {
    error.value = String(reason)
  }
}

onMounted(async () => {
  await tasks?.refresh()
  if (snapshot.value) days.value = snapshot.value.retentionDays
})
console.debug('[template] Showing the background tasks')
</script>

<template>
  <div class="settings-tasks">
    <p v-if="tasks?.error.value" class="tasks-error" role="alert">{{ tasks.error.value }}</p>
    <p v-else-if="snapshot?.locked" class="tasks-hint">The tasks are not available: the data is locked.</p>
    <ul class="task-list">
      <li v-for="task in snapshot?.tasks ?? []" :key="task.key" class="task">
        <RouterLink :to="`/settings/background-tasks/${task.key}`" class="task-name">{{ task.label }}</RouterLink>
        <span class="task-description">{{ task.description }}</span>
      </li>
    </ul>

    <div class="tabs" role="tablist">
      <button
        v-for="item in [
          { id: 'queued', label: 'Queued', count: active.length },
          { id: 'planned', label: 'Planned', count: snapshot?.schedules.length ?? 0 },
          { id: 'history', label: 'History', count: snapshot?.history.length ?? 0 }
        ] as const"
        :key="item.id"
        type="button"
        role="tab"
        class="tab"
        :aria-selected="tab === item.id"
        @click="tab = item.id"
      >
        {{ item.label }} <span class="tab-count">{{ item.count }}</span>
      </button>
    </div>

    <TaskRunList
      v-if="tab === 'queued'"
      :runs="active"
      :labels="labels"
      :show-task="true"
      empty="Nothing is running or waiting."
    />
    <TaskScheduleList v-else-if="tab === 'planned'" :schedules="snapshot?.schedules ?? []" :labels="labels" />
    <template v-else>
      <form class="retention" @submit.prevent="saveRetention">
        <label>
          Keep the history for
          <input v-model.number="days" type="number" min="1" max="365" />
          days
        </label>
        <button type="submit" class="task-button">Save</button>
        <button type="button" class="task-button" @click="purge">Purge now</button>
      </form>
      <TaskRunList
        :runs="snapshot?.history ?? []"
        :labels="labels"
        :show-task="true"
        empty="No task has run yet."
      />
    </template>
    <p v-if="error" class="tasks-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.settings-tasks {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.task-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.task {
  display: flex;
  flex-direction: column;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.task-name {
  color: var(--color-accent);
  font-weight: 700;
  text-decoration: none;
}
.task-description,
.tasks-hint {
  margin: 0;
  color: var(--color-text-muted);
}
.tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--color-border);
}
.tab {
  padding: 6px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--color-text);
  cursor: pointer;
}
.tab[aria-selected='true'] {
  border-bottom-color: var(--color-accent);
  color: var(--color-accent);
}
.tab-count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-selected);
  font-size: 12px;
}
.retention {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
.retention input {
  width: 5rem;
}
.tasks-error {
  margin: 0;
  color: var(--color-accent);
}
.task-button {
  padding: 6px 12px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.task-button:hover {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
</style>
