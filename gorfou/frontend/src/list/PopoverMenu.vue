<script setup lang="ts">
/**
 * An icon-triggered popover: a toggle button and a panel anchored below it. The panel closes on a
 * click outside the popover or on Escape, so that opening another popover closes this one. `active`
 * colors the icon in the accent color, for a panel whose settings are in effect. The parent can call
 * `close()` once the panel's action is done.
 *
 * Used by the List page's Filter, Sort, View and preset buttons; it knows nothing of them.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 *
 * @example
 * <PopoverMenu label="Filter" :active="true"><template #icon><FilterIcon /></template>…</PopoverMenu>
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

defineProps<{
  /** The accessible name of the button and of the panel, such as "Filter". */
  label: string
  /** Whether what the panel sets is in effect. */
  active?: boolean
}>()

const isOpen = ref(false)
const root = ref<HTMLElement | null>(null)

/**
 * Closes the panel when a click lands outside the popover.
 *
 * @param event - a click bubbling up to the document.
 * @example
 * document.addEventListener('click', closeOnOutsideClick)
 */
function closeOnOutsideClick(event: MouseEvent): void {
  if (!isOpen.value) return
  const target = event.target as Node | null
  if (target && root.value?.contains(target)) return
  isOpen.value = false
}

/**
 * Closes the panel on Escape.
 *
 * @param event - a keydown bubbling up to the document.
 * @example
 * document.addEventListener('keydown', closeOnEscape)
 */
function closeOnEscape(event: KeyboardEvent): void {
  if (event.key === 'Escape') isOpen.value = false
}

/**
 * Closes the panel; exposed to the parent.
 *
 * @example
 * popover.value?.close()
 */
function close(): void {
  isOpen.value = false
}

defineExpose({ close })

onMounted(() => {
  document.addEventListener('click', closeOnOutsideClick)
  document.addEventListener('keydown', closeOnEscape)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', closeOnOutsideClick)
  document.removeEventListener('keydown', closeOnEscape)
})
</script>

<template>
  <div ref="root" class="popover-menu">
    <button
      type="button"
      class="popover-menu-trigger"
      :class="{ 'popover-menu-trigger--open': isOpen, 'popover-menu-trigger--active': active }"
      :aria-label="label"
      :aria-description="active ? 'Active' : undefined"
      :title="active ? `${label} (active)` : label"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <slot name="icon" />
    </button>
    <div v-if="isOpen" class="popover-menu-panel" role="dialog" :aria-label="label">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.popover-menu {
  position: relative;
}
.popover-menu-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid var(--color-border);
  background: var(--color-background);
  color: var(--color-text);
  cursor: pointer;
}
.popover-menu-trigger :deep(.icon) {
  width: 18px;
  height: 18px;
}
.popover-menu-trigger:hover,
.popover-menu-trigger--open {
  border-color: var(--color-accent);
  background: var(--color-hover);
}
.popover-menu-trigger--active,
.popover-menu-trigger--active:hover {
  color: var(--color-accent);
}
.popover-menu-panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 10;
  min-width: 220px;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
  color: var(--color-text);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--color-text) 25%, transparent);
}
</style>
