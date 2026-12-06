<script setup lang="ts">
/**
 * A list of runs of tasks: the running one and the queue (with the step in progress, updated live)
 * or the history (with each run's result and progress log). Props: `runs`, the runs to show;
 * `labels`, the name of each task by key; `showTask`, whether each row names its task; `empty`, the
 * text shown when there is no run.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 */
import type { TaskRun } from '../commands'
import { formatTime, statusLabel } from '../tasksFormat'

defineProps<{
  runs: readonly TaskRun[]
  labels: Record<string, string>
  showTask: boolean
  empty: string
}>()
console.debug('[template] Showing a list of task runs')
</script>

<template>
  <p v-if="!runs.length" class="runs-empty">{{ empty }}</p>
  <ul v-else class="runs">
    <li v-for="run in runs" :key="run.id" class="run" :data-status="run.status">
      <div class="run-head">
        <strong v-if="showTask">{{ labels[run.task] ?? run.task }}</strong>
        <span class="run-status">{{ statusLabel(run.status) }}</span>
        <span class="run-time">{{ formatTime(run.finished ?? run.started ?? run.requested) }}</span>
      </div>
      <p v-if="run.status === 'running'" class="run-step" data-test="current-step">
        {{ run.steps[run.steps.length - 1] ?? 'Starting…' }}
      </p>
      <ul v-else-if="run.steps.length" class="run-log">
        <li v-for="(step, index) in run.steps" :key="index">{{ step }}</li>
      </ul>
      <p v-if="run.error" class="run-error">{{ run.error }}</p>
    </li>
  </ul>
</template>

<style scoped>
.runs,
.run-log {
  margin: 0;
  padding: 0;
  list-style: none;
}
.runs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.run {
  padding: 8px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.run[data-status='running'] {
  border-color: var(--color-accent);
}
.run-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.run-status {
  color: var(--color-accent);
}
.run-time,
.run-log {
  color: var(--color-text-muted);
  font-size: 13px;
}
.run-step,
.run-error {
  margin: 4px 0 0;
}
.run-error {
  color: var(--color-accent);
}
.runs-empty {
  margin: 0;
  color: var(--color-text-muted);
}
</style>
