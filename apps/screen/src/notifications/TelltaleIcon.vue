<script setup lang="ts">
import { useDoors } from '../car'
import { openDoors, shapes } from './telltale-shapes'
import type { TelltaleId } from './telltales'

defineProps<{ id: TelltaleId }>()

const { open } = useDoors()
</script>

<template>
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path :d="shapes[id]" />
    <template v-if="id === 'doors'">
      <template v-for="(shape, name) in openDoors" :key="name"><path v-if="open.includes(name)" :d="shape" /></template>
    </template>
  </svg>
</template>

<style scoped>
svg {
  flex: none;
  width: 44px;
  height: 44px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
