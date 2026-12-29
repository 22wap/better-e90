<script setup lang="ts">
import { LOGO_RADIUS } from './boot'
import { bootLayout } from './layouts'
import { LETTERS, roundel } from './roundel'
import { useStage } from './stage'

const { boot } = useStage()
const place = `translate(${bootLayout.carX}px, ${bootLayout.carY}px) scale(${LOGO_RADIUS / 100})`
</script>

<!-- Exactly where the camera sees the badge of the 3D car at that moment: one melts into the other. -->
<template>
  <div>
    <svg v-if="boot && boot.logo > 0" width="1920" height="720" :style="{ opacity: boot.logo }">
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
  </div>
</template>

<style scoped>
svg {
  display: block;
}
</style>
