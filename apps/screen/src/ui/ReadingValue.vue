<script setup lang="ts">
import { formatNumber, type Digits } from './format'

defineProps<{
  label: string
  value: number | null
  unit?: string
  digits?: Digits
  warn?: boolean
}>()
</script>

<template>
  <div>
    <p class="label">{{ label }}</p>
    <p class="value" :class="{ warn }">
      {{ formatNumber(value, digits) }}<span v-if="unit" class="unit">{{ unit }}</span>
    </p>
  </div>
</template>

<style scoped>
.label {
  font-size: var(--type-caption);
  color: var(--text-dim);
  white-space: nowrap;
}
.value {
  font-size: var(--type-value);
  font-weight: 500;
  white-space: nowrap;
}
.unit {
  margin-left: 7px;
  font-size: var(--type-caption);
  font-weight: 400;
  color: var(--text-dim);
}
.warn {
  color: var(--amber);
}
</style>
