<script setup lang="ts">
import { computed } from 'vue'
import { formatNumber, type Digits } from './format'

const props = defineProps<{
  label: string
  /** A text is shown as it is. */
  value: number | string | null
  unit?: string
  digits?: Digits
  warn?: boolean
}>()
const shown = computed(() => (typeof props.value === 'string' ? props.value : formatNumber(props.value, props.digits)))
</script>

<template>
  <div>
    <p class="label">{{ label }}</p>
    <p class="value" :class="{ warn }">
      {{ shown }}<span v-if="unit" class="unit">{{ unit }}</span>
    </p>
  </div>
</template>

<style scoped>
.label {
  font-size: 21px;
  color: var(--text-dim);
  white-space: nowrap;
}
.value {
  font-size: 36px;
  font-weight: 500;
  white-space: nowrap;
}
.unit {
  margin-left: 7px;
  font-size: 22px;
  font-weight: 400;
  color: var(--text-dim);
}
.warn {
  color: var(--amber);
}
</style>
