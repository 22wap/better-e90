<script setup lang="ts">
import { needsCare, readings, useReadings } from '../../../car'
import type { Widget } from '../pages'
import { readingText, unitOf } from '../reading-text'

const { widget } = defineProps<{ widget: Widget }>()

const { value } = useReadings()
const rows = widget.keys.map(key => ({ reading: readings[key], value: value(key) }))
</script>

<template>
  <ul class="rows">
    <li v-for="{ reading, value: current } in rows" :key="reading.key">
      <span class="name">{{ reading.label }}</span>
      <span class="reading" :class="{ care: needsCare(reading, current.value) }">
        {{ readingText(reading, current.value) }}<small v-if="unitOf(reading) && current.value !== null">{{ unitOf(reading) }}</small>
      </span>
    </li>
  </ul>
</template>

<style scoped>
.care {
  color: var(--amber);
}
</style>
