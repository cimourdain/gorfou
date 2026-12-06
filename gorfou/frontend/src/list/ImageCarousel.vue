<script setup lang="ts">
/**
 * The cover of an element, as in the inspiration applications' cards: a portrait picture (2:3) that
 * fills its container, with the title's initials in its place when the element has no picture or the
 * picture can't be loaded. With several pictures, a left and a right button show the previous and the
 * next one (wrapping around) and a counter such as `2/3` says which. `compact` is the table's
 * thumbnail: smaller buttons and no counter.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 *
 * @example
 * <ImageCarousel :images="['a.png', 'b.png']" label="Dune" />
 */
import { computed, reactive, ref, watch } from 'vue'

const props = defineProps<{
  /** The image addresses; none for the placeholder. */
  images: readonly string[]
  /** What the pictures show: the alternative text, and the placeholder's initials. */
  label: string
  /** The table's thumbnail. */
  compact?: boolean
}>()

const index = ref(0)
const failed = reactive(new Set<string>())
const count = computed(() => props.images.length)
const address = computed(() => props.images[index.value])
const broken = computed(() => address.value === undefined || failed.has(address.value))
const initials = computed(() =>
  props.label
    .split(/\s+/)
    .filter((word) => /[a-zA-Z0-9]/.test(word))
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('')
)
watch(count, () => {
  if (index.value >= count.value) index.value = 0
})

/**
 * Moves to the previous or the next picture, wrapping around.
 *
 * @param step - -1 for the previous, 1 for the next.
 * @example
 * move(1)
 */
function move(step: -1 | 1): void {
  index.value = (index.value + step + count.value) % count.value
}
</script>

<template>
  <div class="carousel" :class="{ 'carousel--compact': compact }">
    <img
      v-if="!broken"
      class="carousel-image"
      :src="address"
      :alt="`${label}, picture ${index + 1} of ${count}`"
      loading="lazy"
      @error="failed.add(address)"
    />
    <span v-else class="carousel-initials" aria-hidden="true">{{ initials }}</span>
    <template v-if="count > 1">
      <button
        type="button"
        class="carousel-button carousel-previous"
        aria-label="Previous image"
        @click="move(-1)"
      >
        ‹
      </button>
      <button
        type="button"
        class="carousel-button carousel-next"
        aria-label="Next image"
        @click="move(1)"
      >
        ›
      </button>
      <span v-if="!compact" class="carousel-counter">{{ index + 1 }}/{{ count }}</span>
    </template>
  </div>
</template>

<style scoped>
.carousel {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border-radius: 6px;
  border: 1px solid var(--color-border);
}
.carousel-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.carousel-initials {
  font-size: 20px;
  font-weight: 600;
  opacity: 0.6;
}
.carousel--compact .carousel-initials {
  font-size: 14px;
}
.carousel-button {
  position: absolute;
  top: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  transform: translateY(-50%);
  border: 1px solid var(--color-border);
  border-radius: 50%;
  background: var(--color-background);
  color: var(--color-text);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.85;
}
.carousel--compact .carousel-button {
  width: 16px;
  height: 16px;
  font-size: 12px;
}
.carousel-button:hover {
  border-color: var(--color-accent);
  opacity: 1;
}
.carousel-previous {
  left: 4px;
}
.carousel-next {
  right: 4px;
}
.carousel-counter {
  position: absolute;
  right: 6px;
  bottom: 6px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-background);
  color: var(--color-text);
  font-size: 11px;
}
</style>
