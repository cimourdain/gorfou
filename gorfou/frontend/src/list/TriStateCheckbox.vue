<script setup lang="ts">
/**
 * A labelled tri-state checkbox of the Filter popover. Its `state` is `include` (a tick), `exclude`
 * (a cross) or `unset` (an empty box); a click emits `cycle`, and the parent moves the state on
 * (see `cycleValue`). It holds no filtering logic.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 *
 * @example
 * <TriStateCheckbox label="Ada" state="include" @cycle="cycle('owner', 'Ada')" />
 */
import { computed } from 'vue'

const props = defineProps<{
  /** The text next to the box. */
  label: string
  /** The current state. */
  state: 'include' | 'exclude' | 'unset'
}>()
defineEmits<{ cycle: [] }>()

const symbol = computed(() =>
  props.state === 'include' ? '✓' : props.state === 'exclude' ? '✕' : ''
)
const description = computed(() =>
  props.state === 'include' ? 'included' : props.state === 'exclude' ? 'excluded' : 'not set'
)
</script>

<template>
  <button
    type="button"
    class="tri-state"
    :class="`tri-state--${state}`"
    :aria-label="`${label}: ${description}`"
    @click="$emit('cycle')"
  >
    <span class="tri-state-box" aria-hidden="true">{{ symbol }}</span>
    <span>{{ label }}</span>
  </button>
</template>

<style scoped>
.tri-state {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 13px;
  text-align: start;
  cursor: pointer;
}
.tri-state-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}
.tri-state--include .tri-state-box {
  border-color: var(--color-accent);
  background: var(--color-accent);
  color: var(--color-background);
}
.tri-state--exclude .tri-state-box {
  border-color: var(--color-text);
  border-style: dashed;
}
.tri-state--exclude > span:last-child {
  text-decoration: line-through;
}
</style>
