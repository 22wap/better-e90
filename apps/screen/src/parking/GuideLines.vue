<script setup lang="ts">
import { computed } from 'vue'
import { useSteering } from '../car'
import { usePreferences } from '../preferences/preferences'
import { guidesOf, projector } from './guides'

const { aspect } = defineProps<{ /** Width over height of what the camera gives. */ aspect: number }>()

const preferences = usePreferences()
const { angle } = useSteering()
const project = computed(() => projector(preferences.cameraPose, aspect))
const guides = computed(() => (preferences.cameraGuides && angle.value !== null ? guidesOf(angle.value, project.value) : null))
const all = computed(() => guides.value && Object.values({ ...guides.value.sides, wheels: guides.value.wheels }).join('') + Object.values(guides.value.marks).join(''))
</script>

<!-- Where the car goes with the steering wheel as it is. -->
<template>
  <svg v-if="guides" viewBox="0 0 1280 720" aria-hidden="true">
    <path class="under" :d="all!" />
    <path class="wheels" :d="guides.wheels" />
    <path v-for="reach in (['far', 'near', 'stop'] as const)" :key="reach" :class="reach" :d="guides.sides[reach] + guides.marks[reach]" />
  </svg>
</template>

<style scoped>
svg {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
path {
  fill: none;
  stroke-width: 5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
/* Keeps the lines readable on snow and on a white wall. */
.under {
  stroke: #000;
  stroke-width: 9;
  opacity: 0.45;
}
.wheels {
  stroke: var(--text);
  stroke-width: 2.5;
  opacity: 0.7;
}
.far {
  stroke: var(--text);
}
.near {
  stroke: var(--amber);
}
.stop {
  stroke: var(--red);
}
</style>
