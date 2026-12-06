<script setup lang="ts">
/**
 * The pictures of an element: the current one, with a left and a right button to view the previous
 * and the next one (wrapping around) and a "2/3" counter, when there are several. With one picture it
 * shows the picture alone; with none, nothing.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 *
 * @example
 * <ImageCarousel :images="['a.png', 'b.png']" label="Dune" />
 */
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  /** The image addresses. */
  images: readonly string[]
  /** What the pictures show, for their alternative text. */
  label: string
}>()

const index = ref(0)
const count = computed(() => props.images.length)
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
  <div v-if="count > 0" class="carousel">
    <img
      class="carousel-image"
      :src="images[index]"
      :alt="`${label}, picture ${index + 1} of ${count}`"
    />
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
      <span class="carousel-counter">{{ index + 1 }}/{{ count }}</span>
    </template>
  </div>
</template>

<style scoped>
.carousel {
  position: relative;
  overflow: hidden;
  border-radius: 6px;
  border: 1px solid var(--color-border);
}
.carousel-image {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
}
.carousel-button {
  position: absolute;
  top: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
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
.carousel-button:hover {
  border-color: var(--color-accent);
  opacity: 1;
}
.carousel-previous {
  left: 6px;
}
.carousel-next {
  right: 6px;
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
