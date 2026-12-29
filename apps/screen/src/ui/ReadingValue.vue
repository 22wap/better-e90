<script setup lang="ts">
import type { Ref } from 'vue'

/** Given as they are, so that whoever places the reading does not follow its values. */
defineProps<{ label: string; unit: string; text: Readonly<Ref<string>>; warn?: Readonly<Ref<boolean>> }>()
</script>

<template>
  <div>
    <p class="label">{{ label }}</p>
    <p class="value" :class="{ warn: warn?.value }">
      {{ text.value }}<span class="unit">{{ unit }}</span>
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
