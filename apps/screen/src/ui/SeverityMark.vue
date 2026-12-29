<script setup lang="ts">
import type { CheckControlSeverity } from '@e90/protocol'

defineProps<{ severity: CheckControlSeverity }>()
</script>

<template>
  <svg :class="severity" viewBox="0 0 24 24" aria-hidden="true">
    <path v-if="severity === 'stop'" d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" />
    <path v-else-if="severity === 'warning'" d="M12 3 22.5 21h-21z" />
    <circle v-else cx="12" cy="12" r="10" />
    <path class="sign" d="M12 8.5v6M12 17v2" />
  </svg>
</template>

<style scoped>
svg {
  flex: none;
  width: 32px;
  height: 32px;
}
.stop {
  fill: var(--red);
}
.warning {
  fill: var(--amber);
}
.info {
  fill: var(--text-dim);
}
.sign {
  stroke: var(--background);
  stroke-width: 2.4;
}
</style>
