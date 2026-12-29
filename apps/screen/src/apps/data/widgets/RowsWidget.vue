<script setup lang="ts">
import { computed } from 'vue'
import { needsCare, readings, useReadings } from '../../../car'
import type { Widget } from '../pages'
import { readingText, unitOf } from '../reading-text'

const { widget } = defineProps<{ widget: Widget }>()

const { value } = useReadings()
const rows = widget.keys.map(key => {
  const reading = readings[key]
  const current = value(key)
  return {
    key,
    label: reading.label,
    text: computed(() => readingText(reading, current.value)),
    unit: computed(() => (current.value === null ? '' : unitOf(reading))),
    care: computed(() => needsCare(reading, current.value)),
  }
})
</script>

<template>
  <ul class="rows">
    <li v-for="{ key, label, text, unit, care } in rows" :key="key">
      <span class="name">{{ label }}</span>
      <span class="reading" :class="{ care: care.value }">
        {{ text.value }}<small v-if="unit.value">{{ unit.value }}</small>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.care {
  color: var(--amber);
}
</style>
