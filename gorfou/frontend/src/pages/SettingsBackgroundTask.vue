<script setup lang="ts">
/**
 * A background task's own page, `/settings/background-tasks/:key`, with three tabs: **Task
 * definition** (its name, its description and "Run now", which queues the run behind the running
 * task exactly as every other request), **Plannification** (this task's own schedules: add, edit,
 * remove a frequency) and **History** (this task's own past runs, and the run in progress or
 * waiting, with the current step updated live).
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { taskRun } from '../commands'
import { useTasksStore } from '../tasksStore'
import TaskRunList from './TaskRunList.vue'
import TaskScheduleList from './TaskScheduleList.vue'

const route = useRoute()
const tasks = useTasksStore()
const tab = ref<'definition' | 'plan' | 'history'>('definition')
const note = ref('')
const error = ref('')

const key = computed(() => String(route.params.key))
const snapshot = computed(() => tasks?.snapshot.value ?? null)
const task = computed(() => snapshot.value?.tasks.find((t) => t.key === key.value) ?? null)
const labels = computed(() => (task.value ? { [task.value.key]: task.value.label } : {}))
const schedules = computed(() => (snapshot.value?.schedules ?? []).filter((s) => s.task === key.value))
/** This task's runs: the one in progress, the ones waiting, then the past ones. */
const runs = computed(() => {
  const s = snapshot.value
  if (!s) return []
  return [...(s.running ? [s.running] : []), ...s.queued, ...s.history].filter((r) => r.task === key.value)
})

/**
 * Requests a run of this task: it starts at once, or waits behind the running one.
 *
 * @returns a promise settled once it was requested or the reason is shown.
 * @example
 * await runNow()
 */
async function runNow(): Promise<void> {
  note.value = ''
  error.value = ''
  try {
    await taskRun(key.value)
    console.info('[template] The user requested a task run')
    note.value = 'The run was requested.'
    await tasks?.refresh()
  } catch (reason) {
    console.error('[template] The run could not be requested:', reason)
    error.value = String(reason)
  }
}

onMounted(() => tasks?.refresh())
console.debug('[template] Showing a background task')
</script>

<template>
  <div class="task-page">
    <p v-if="snapshot && !task" class="task-error" role="alert">This task doesn't exist.</p>
    <template v-else-if="task">
      <h3 class="task-title">{{ task.label }}</h3>
      <div class="tabs" role="tablist">
        <button
          v-for="item in [
            { id: 'definition', label: 'Task definition' },
            { id: 'plan', label: 'Plannification' },
            { id: 'history', label: 'History' }
          ] as const"
          :key="item.id"
          type="button"
          role="tab"
          class="tab"
          :aria-selected="tab === item.id"
          @click="tab = item.id"
        >
          {{ item.label }}
        </button>
      </div>
      <div v-if="tab === 'definition'" class="definition">
        <p>{{ task.description }}</p>
        <button type="button" class="task-button" @click="runNow">Run now</button>
        <p v-if="note" role="status">{{ note }}</p>
      </div>
      <TaskScheduleList v-else-if="tab === 'plan'" :schedules="schedules" :labels="labels" :task="key" />
      <TaskRunList
        v-else
        :runs="runs"
        :labels="labels"
        :show-task="false"
        empty="This task has not run yet."
      />
      <p v-if="error" class="task-error" role="alert">{{ error }}</p>
    </template>
  </div>
</template>

<style scoped>
.task-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.task-title {
  margin: 0;
}
.definition {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.definition p {
  margin: 0;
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
.task-error {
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
