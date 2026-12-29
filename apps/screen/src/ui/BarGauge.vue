<script setup lang="ts">
import { computed } from 'vue'
import { formatNumber, type Digits } from './format'

const props = defineProps<{
  label: string
  value: number | null
  unit: string
  min: number
  max: number
  digits?: Digits
  /** What the car is aiming at. */
  target?: number | null
}>()

const share = (value: number) => Math.min(1, Math.max(0, (value - props.min) / (props.max - props.min)))
const zero = computed(() => share(0))
/** From zero to the value, on either side of it. */
const fill = computed(() => {
  const at = props.value === null ? zero.value : share(props.value)
  return { transform: `translateX(${Math.min(at, zero.value) * 100}%) scaleX(${Math.abs(at - zero.value)})` }
})
</script>

<template>
  <div>
    <p class="head">
      <span class="label">{{ label }}</span>
      <span v-if="target !== undefined" class="target-value">visé {{ formatNumber(target, digits) }}</span>
      <span class="value">{{ formatNumber(value, digits) }}</span>
      <span class="unit">{{ unit }}</span>
    </p>
    <div class="track">
      <div class="fill" :style="fill" />
      <div v-if="typeof target === 'number'" class="target" :style="{ transform: `translateX(${share(target) * 100}%)` }" />
      <div v-if="min < 0" class="zero" :style="{ transform: `translateX(${zero * 100}%)` }" />
    </div>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
}
.label {
  flex: 1;
  font-size: 22px;
  color: var(--text-dim);
}
.target-value {
  margin-right: 8px;
  font-size: 22px;
  color: var(--text-dim);
}
.value {
  font-size: 34px;
  font-weight: 500;
}
.unit {
  font-size: 22px;
  color: var(--text-dim);
}
.track {
  position: relative;
  height: 14px;
  overflow: hidden;
}
.track::before {
  content: '';
  position: absolute;
  inset: 4px 0;
  background: var(--line);
}
.fill,
.target,
.zero {
  position: absolute;
  inset: 4px 0;
  transform-origin: left;
}
.fill {
  background: var(--amber);
}
.target,
.zero {
  inset: 0;
}
.target::before,
.zero::before {
  content: '';
  position: absolute;
  left: -1px;
  width: 3px;
  height: 100%;
  background: var(--text);
}
.zero::before {
  width: 2px;
  background: var(--text-dim);
}
</style>
