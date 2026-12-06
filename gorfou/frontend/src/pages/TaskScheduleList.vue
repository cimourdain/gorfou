<script setup lang="ts">
/**
 * A list of schedules. Read-only across the tasks (each row names its task and when it runs next);
 * on a task's own page it is editable too: "Add a schedule" and each row's Edit and Remove take a
 * frequency, **once** at a date and time or **every** N minutes, hours, days or weeks. Props:
 * `schedules`, the schedules to show; `labels`, the name of each task by key; `task`, the task
 * whose schedules are edited (none: read-only).
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import { ref } from 'vue'
import { taskSchedulePut, taskScheduleRemove, type TaskFrequency, type TaskSchedule } from '../commands'
import { useTasksStore } from '../tasksStore'
import { describeFrequency, formatTime } from '../tasksFormat'

const props = defineProps<{
  schedules: readonly TaskSchedule[]
  labels: Record<string, string>
  task?: string
}>()
const tasks = useTasksStore()
const editing = ref<string | null | undefined>(undefined)
const kind = ref<'once' | 'every'>('every')
const at = ref('')
const every = ref(1)
const unit = ref<'minutes' | 'hours' | 'days' | 'weeks'>('days')
const error = ref('')

/**
 * Opens the form, empty to add or filled with a schedule to edit.
 *
 * @param schedule - the schedule to edit, none to add one.
 * @example
 * edit()
 */
function edit(schedule?: TaskSchedule): void {
  error.value = ''
  editing.value = schedule?.id ?? null
  const frequency = schedule?.frequency
  kind.value = frequency?.kind ?? 'every'
  if (frequency?.kind === 'once') {
    const date = new Date(frequency.at - new Date().getTimezoneOffset() * 60_000)
    at.value = date.toISOString().slice(0, 16)
  } else {
    at.value = ''
    every.value = frequency?.every ?? 1
    unit.value = frequency?.unit ?? 'days'
  }
}

/**
 * Saves the form's schedule.
 *
 * @returns a promise settled once it is saved or the reason is shown.
 * @example
 * await save()
 */
async function save(): Promise<void> {
  if (!props.task) return
  let frequency: TaskFrequency
  if (kind.value === 'once') {
    const when = new Date(at.value).getTime()
    if (!at.value || Number.isNaN(when)) {
      error.value = 'Choose the date and time of the run.'
      return
    }
    frequency = { kind: 'once', at: when }
  } else {
    if (!Number.isInteger(every.value) || every.value < 1) {
      error.value = 'Repeat every 1 or more.'
      return
    }
    frequency = { kind: 'every', every: every.value, unit: unit.value }
  }
  try {
    await taskSchedulePut(editing.value ?? null, props.task, frequency)
    console.info('[template] The user saved a task schedule')
    editing.value = undefined
    await tasks?.refresh()
  } catch (reason) {
    console.error('[template] The schedule could not be saved:', reason)
    error.value = String(reason)
  }
}

/**
 * Removes a schedule.
 *
 * @param id - the schedule's identifier.
 * @returns a promise settled once it is removed or the reason is shown.
 * @example
 * await remove('schedule-1')
 */
async function remove(id: string): Promise<void> {
  try {
    await taskScheduleRemove(id)
    console.info('[template] The user removed a task schedule')
    await tasks?.refresh()
  } catch (reason) {
    error.value = String(reason)
  }
}
console.debug('[template] Showing a list of task schedules')
</script>

<template>
  <div class="schedules">
    <p v-if="!schedules.length" class="schedules-empty">
      {{ task ? 'This task runs only when you ask: it has no schedule.' : 'No schedule is planned.' }}
    </p>
    <ul v-else class="schedule-list">
      <li v-for="schedule in schedules" :key="schedule.id" class="schedule">
        <strong v-if="!task">{{ labels[schedule.task] ?? schedule.task }}</strong>
        <span>{{ describeFrequency(schedule.frequency) }}</span>
        <span class="schedule-next">Next run: {{ formatTime(schedule.nextRun) }}</span>
        <template v-if="task">
          <button type="button" class="task-button" @click="edit(schedule)">Edit</button>
          <button type="button" class="task-button" @click="remove(schedule.id)">Remove</button>
        </template>
      </li>
    </ul>
    <button v-if="task && editing === undefined" type="button" class="task-button" @click="edit()">
      Add a schedule
    </button>
    <form v-if="task && editing !== undefined" class="schedule-form" @submit.prevent="save">
      <label>
        Run
        <select v-model="kind">
          <option value="every">repeatedly</option>
          <option value="once">once</option>
        </select>
      </label>
      <label v-if="kind === 'once'">
        At
        <input v-model="at" type="datetime-local" />
      </label>
      <template v-else>
        <label>
          Every
          <input v-model.number="every" type="number" min="1" />
        </label>
        <label>
          Unit
          <select v-model="unit">
            <option value="minutes">minutes</option>
            <option value="hours">hours</option>
            <option value="days">days</option>
            <option value="weeks">weeks</option>
          </select>
        </label>
      </template>
      <button type="submit" class="task-button">Save the schedule</button>
      <button type="button" class="task-button" @click="editing = undefined">Cancel</button>
    </form>
    <p v-if="error" class="schedules-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.schedules {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}
.schedule-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-self: stretch;
}
.schedule {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.schedule-next,
.schedules-empty {
  color: var(--color-text-muted);
}
.schedules-empty {
  margin: 0;
}
.schedule-form {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 8px;
}
.schedule-form label {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.schedules-error {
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
