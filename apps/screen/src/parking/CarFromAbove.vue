<script setup lang="ts">
import { computed, useId } from 'vue'
import type { Opening } from '../car'
import { useOpenings } from '../notifications/openings'
import { usePreferences } from '../preferences/preferences'
import * as shape from './car-shape'
import { zoneOfSteps } from './steps'
import type { Obstacles } from './use-obstacles'

const { obstacles, frame = 'all' } = defineProps<{ obstacles: Obstacles; /** The whole car, or the end of it that matters. */ frame?: keyof typeof shape.frames }>()

const preferences = usePreferences()
const openings = useOpenings()
const open = computed(() => new Set<Opening>(openings.value))
const shade = useId()

const sectors = obstacles.sensors.map(({ name, end, rank, fitted, lit }) => ({ name, fitted, lit, steps: shape.sector(end, rank) }))
const doors = [
  { name: 'frontLeft', side: -1, ...shape.doors.front },
  { name: 'frontRight', side: 1, ...shape.doors.front },
  { name: 'rearLeft', side: -1, ...shape.doors.rear },
  { name: 'rearRight', side: 1, ...shape.doors.rear },
] as const
</script>

<!-- Front upwards, in cm. A drawing and not the 3D car: it is there from the first picture, whatever is still being prepared. -->
<template>
  <svg :viewBox="shape.frames[frame]" aria-hidden="true">
    <defs>
      <linearGradient :id="shade">
        <stop offset="0" stop-color="#000" stop-opacity="0.3" />
        <stop offset="0.2" stop-color="#fff" stop-opacity="0.14" />
        <stop offset="0.8" stop-color="#fff" stop-opacity="0.14" />
        <stop offset="1" stop-color="#000" stop-opacity="0.3" />
      </linearGradient>
    </defs>

    <template v-for="{ name, fitted, lit, steps } in sectors" :key="name">
      <g v-if="fitted.value" class="sector" :class="zoneOfSteps(lit.value)" :stroke-width="shape.STEP_WIDTH">
        <path v-for="(d, step) in steps" :key="step" :d="d" :class="{ lit: step < lit.value }" />
      </g>
    </template>

    <template v-for="{ name, side, hinge, length } in doors" :key="name">
      <rect v-if="open.has(name)" class="door" x="-8" width="8" :height="length" rx="3" :transform="`scale(${side} 1) translate(89 ${hinge}) rotate(-30)`" />
    </template>

    <g :fill="preferences.carColour">
      <path v-for="side in [1, -1]" :key="side" class="edge" :d="shape.mirror" :transform="`scale(${side} 1)`" />
      <path :d="shape.body" />
    </g>
    <path class="edge" :d="shape.body" :fill="`url(#${shade})`" />
    <path class="lid" :class="{ open: open.has('bonnet') }" :d="shape.bonnet" />
    <path class="lid" :class="{ open: open.has('boot') }" :d="shape.boot" />
    <path class="glass" :d="shape.windscreen" />
    <path class="glass" :d="shape.rearWindow" />
    <g v-for="side in [1, -1]" :key="side" :transform="`scale(${side} 1)`">
      <path class="glass" :d="shape.sideWindow" />
      <path d="M59 239H79" :stroke="preferences.carColour" stroke-width="6" />
      <path class="headlamp" :d="shape.headlamp" />
      <path class="tail-lamp" :d="shape.tailLamp" />
    </g>
  </svg>
</template>

<style scoped>
.sector {
  fill: none;
  stroke: var(--line);
}
.far .lit {
  stroke: var(--text);
}
.near .lit,
.close .lit {
  stroke: var(--amber);
}
.stop .lit {
  stroke: var(--red);
}

/* Drawn over any paint: a black car must stand out from the black around it. */
.edge {
  stroke: rgb(242 239 233 / 0.55);
  stroke-width: 2;
}
.lid {
  fill: none;
  stroke: rgb(0 0 0 / 0.35);
  stroke-width: 1.5;
}
.glass {
  fill: #0a0b0d;
  stroke: rgb(242 239 233 / 0.22);
  stroke-width: 1;
}
.headlamp {
  fill: #dfe5ea;
  stroke: rgb(0 0 0 / 0.45);
  stroke-width: 1.5;
}
/* Dull: a bright red only ever says stop. */
.tail-lamp {
  fill: #7d211b;
}
.door {
  fill: var(--amber);
}
.lid.open {
  fill: rgb(255 126 0 / 0.35);
  stroke: var(--amber);
  stroke-width: 4;
}
</style>
