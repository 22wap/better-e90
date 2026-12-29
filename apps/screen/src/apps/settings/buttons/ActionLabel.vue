<script setup lang="ts">
import type { Choice } from './button-actions'

/** What a button does, beside its drawing. */
defineProps<{ choice: Choice }>()
</script>

<template>
  <span class="action">
    <component :is="choice.icon" class="icon" :size="26" :stroke-width="1.75" aria-hidden="true" />
    <span class="label">{{ choice.label }}</span>
  </span>
</template>

<style scoped>
.action {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 100%;
  font-weight: 500;
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
