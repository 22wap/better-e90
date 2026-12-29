<script setup lang="ts">
import { provide } from 'vue'
import { carKey, useCar } from './car'
import { restingCar } from './resting'

const { resting } = defineProps<{ /** Out of sight: what is inside no longer follows the car, and catches up afterwards. */ resting: boolean }>()

provide(
  carKey,
  restingCar(useCar(), () => resting),
)
</script>

<template>
  <slot />
</template>
