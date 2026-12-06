<script setup lang="ts">
/**
 * A theme's preview: five small mock pages (Home, List, Settings, About and the unlock prompt) drawn with made-up data in
 * the colors of a theme, not the application's live state. It sets the theme's tokens on its own
 * root element, so everything inside reads them: the gallery shows one per theme and the editor
 * follows its draft with one. A new page of the application adds its own mock here.
 *
 * Part of the template's frontend package, which a template update replaces. Exports the
 * component as the default.
 *
 * @example
 * <ThemePreview :tokens="store.tokensOf(theme)" :scheme="theme.scheme" />
 */
import { computed } from 'vue'

const props = defineProps<{
  /** The value of each token, the template's and the application's. */
  tokens: Record<string, string>
  /** The theme's color scheme. */
  scheme: 'light' | 'dark'
}>()

const style = computed(() => ({ ...props.tokens, colorScheme: props.scheme }))
</script>

<template>
  <div class="theme-preview" :style="style" aria-hidden="true">
    <div class="preview-sidebar">
      <span class="preview-dot preview-dot--selected"></span>
      <span class="preview-dot"></span>
      <span class="preview-dot"></span>
    </div>
    <div class="preview-pages">
      <section class="preview-page" data-preview="home">
        <strong class="preview-title">Home</strong>
        <span class="preview-text">Welcome back</span>
        <span class="preview-muted">3 notes</span>
      </section>
      <section class="preview-page" data-preview="list">
        <strong class="preview-title">List</strong>
        <span class="preview-search">Search…</span>
        <span class="preview-card">
          <span>Garden club</span>
          <span class="preview-tag">0.4Mb</span>
        </span>
        <span class="preview-card preview-card--hover">Budget draft</span>
      </section>
      <section class="preview-page" data-preview="settings">
        <strong class="preview-title">Settings</strong>
        <span class="preview-nav preview-nav--selected">General</span>
        <span class="preview-nav">Themes</span>
        <span class="preview-link">A link</span>
      </section>
      <section class="preview-page" data-preview="about">
        <strong class="preview-title">About</strong>
        <span class="preview-text">Version 1.2.0</span>
        <span class="preview-tag">Update</span>
        <span class="preview-link">A link</span>
      </section>
      <section class="preview-page" data-preview="unlock">
        <strong class="preview-title">Unlock</strong>
        <span class="preview-card">
          <span class="preview-muted">Password</span>
          <span class="preview-search">••••••</span>
        </span>
      </section>
    </div>
  </div>
</template>

<style scoped>
.theme-preview {
  display: flex;
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  overflow: hidden;
  background: var(--color-background);
  color: var(--color-text);
  font-size: 10px;
  line-height: 14px;
  scrollbar-color: var(--color-scrollbar) var(--color-background);
}
.preview-sidebar {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 6px;
  width: 22px;
  padding: 8px 6px;
  box-sizing: border-box;
  border-right: 1px solid var(--color-border);
  background: var(--color-surface);
}
.preview-dot {
  height: 10px;
  border-radius: 3px;
  background: var(--color-hover);
}
.preview-dot--selected {
  background: var(--color-selected);
}
.preview-pages {
  display: flex;
  flex: 1;
  min-width: 0;
  gap: 6px;
  padding: 8px;
}
.preview-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.preview-title {
  color: var(--color-text);
}
.preview-muted {
  color: var(--color-text-muted);
}
.preview-search {
  padding: 2px 4px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-muted);
}
.preview-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 3px 4px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  background: var(--color-surface);
}
.preview-card--hover {
  background: var(--color-hover);
}
.preview-tag {
  align-self: flex-start;
  padding: 0 4px;
  border: 1px solid var(--color-accent);
  border-radius: 999px;
  color: var(--color-accent);
}
.preview-nav {
  padding: 1px 4px;
  border-radius: 4px;
}
.preview-nav--selected {
  background: var(--color-selected);
  color: var(--color-accent);
}
.preview-link {
  color: var(--color-accent);
}
</style>
