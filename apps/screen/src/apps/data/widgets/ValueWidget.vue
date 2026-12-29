<script setup lang="ts">
import { computed } from 'vue'
import { needsCare, readings, useReadings } from '../../../car'
import type { Widget } from '../pages'
import { longestText, readingText, unitOf } from '../reading-text'
import { fittingSize, innerSize } from './frame'

const { widget } = defineProps<{ widget: Widget }>()

const reading = readings[widget.keys[0]!]
const unit = unitOf(reading)
const value = useReadings().value(reading.key)
const { width, height } = innerSize(widget)
const size = fittingSize(longestText(reading), width - (unit ? 14 + unit.length * 12 : 0), Math.min(150, (height - 26) * 0.76))
const text = computed(() => readingText(reading, value.value))
const care = computed(() => needsCare(reading, value.value))
const known = computed(() => value.value !== null)
</script>

<template>
  <p class="figure" :class="{ care }" :style="{ fontSize: `${size}px` }">
    {{ text }}<small v-if="unit && known">{{ unit }}</small>
  </p>
</template>

<style scoped>
.figure {
  overflow: hidden;
  font-weight: 500;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}
small {
  margin-left: 12px;
  font-size: var(--type-body);
  font-weight: 400;
  color: var(--text-dim);
}
.care {
  color: var(--amber);
}
</style>
