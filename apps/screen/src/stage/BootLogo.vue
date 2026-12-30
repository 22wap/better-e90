<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { LOGO_IN, LOGO_RADIUS, soft } from './boot'
import { bootLayout } from './layouts'
import { LETTERS, roundel } from './roundel'
import { useStage } from './stage'

const STEPS = 24

const { boot, phase } = useStage()
const logo = useTemplateRef('logo')
const place = `translate(${bootLayout.carX}px, ${bootLayout.carY}px) scale(${LOGO_RADIUS / 100})`

// The same fade as `bootFrame`, but played by the browser itself: it does not stop while the main thread prepares the car and the map.
watch(logo, svg => {
  const [from, to] = LOGO_IN
  svg?.animate(
    { opacity: Array.from({ length: STEPS + 1 }, (_, step) => soft(step / STEPS)) },
    { delay: from * 1000, duration: (to - from) * 1000, fill: 'backwards' },
  )
})
</script>

<!-- Exactly where the camera sees the badge of the 3D car at that moment: one melts into the other. -->
<template>
  <svg v-if="boot" v-show="phase === 'boot'" ref="logo" width="1920" height="720" :style="{ opacity: boot.logo }">
    <g :style="{ transform: place }">
      <path
        v-for="({ d, fill, angle }, index) in roundel"
        :key="index"
        :d="d"
        :fill="fill"
        fill-rule="evenodd"
        :transform="angle === undefined ? undefined : `rotate(${angle}) translate(0 ${-LETTERS})`"
      />
    </g>
  </svg>
</template>

<style scoped>
svg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  will-change: opacity;
}
</style>
