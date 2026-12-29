<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{ label: string; detail?: string | null; icon?: Component; active?: boolean; refused?: boolean }>()
</script>

<template>
  <div class="row" :class="{ active }">
    <component :is="icon" v-if="icon" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
    <p class="text">
      <span class="label">{{ label }}</span>
      <span v-if="detail" class="detail" :class="{ refused }">{{ detail }}</span>
    </p>
    <slot />
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 92px;
  border-top: 1px solid var(--line);
  text-align: left;
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.active .icon {
  color: var(--amber);
}
.text {
  flex: 1;
  min-width: 0;
}
.label,
.detail {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.label {
  font-weight: 500;
}
.detail {
  margin-top: 2px;
  font-size: var(--type-caption);
  color: var(--text-dim);
}
.refused {
  color: var(--red);
  white-space: normal;
}
</style>
