<script setup lang="ts">
import type { Component } from 'vue'

/** The button of the whole screen. `label` is always given: read aloud when only the icon shows. */
const { active = undefined } = defineProps<{
  label: string
  icon?: Component
  iconOnly?: boolean
  /** Selected, or switched on. */
  active?: boolean
  /** No surface: for a secondary action, or a button standing on the map or the car. */
  quiet?: boolean
}>()
</script>

<template>
  <button type="button" :class="{ active, quiet, square: iconOnly }" :aria-label="iconOnly ? label : undefined" :aria-pressed="active || undefined">
    <component :is="icon" v-if="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
    <span v-if="!iconOnly">{{ label }}</span>
  </button>
</template>

<style scoped>
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  flex: none;
  min-width: var(--touch);
  height: var(--touch);
  padding: 0 var(--space-3);
  border-radius: var(--radius);
  background: var(--button);
  font-weight: 500;
  white-space: nowrap;
  transition: opacity var(--quick);
}
button:active {
  opacity: 0.6;
}
button:disabled {
  opacity: 0.35;
}
.square {
  width: var(--touch);
  padding: 0;
}
.quiet {
  background: none;
}
.active {
  color: var(--amber);
}
</style>
