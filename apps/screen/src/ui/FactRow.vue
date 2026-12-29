<script setup lang="ts">
import { computed } from 'vue'
import { DASH } from './format'

/** One line to read: never looks like something to touch. */
const { value } = defineProps<{ label: string; value: string | boolean | null; warn?: boolean }>()
const shown = computed(() => (value === null ? DASH : value === true ? 'Oui' : value === false ? 'Non' : value))
</script>

<template>
  <p class="fact">
    <span class="label">{{ label }}</span><span class="value" :class="{ warn }">{{ shown }}</span>
  </p>
</template>

<style scoped>
.fact {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: var(--type-body);
  white-space: nowrap;
}
.label {
  color: var(--text-dim);
}
.value {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
}
.warn {
  color: var(--amber);
}
</style>
