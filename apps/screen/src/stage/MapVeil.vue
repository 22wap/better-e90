<script setup lang="ts">
import { useTemplateRef, onMounted } from 'vue'
import { layouts } from './layouts'
import { useStage } from './stage'

const veil = useTemplateRef('veil')
const { onLayout } = useStage()

onMounted(() =>
  onLayout(({ mapX, mapY, mapWidth, mapHeight, mapOpacity }) => {
    const { style } = veil.value!
    const shade = 1 - mapOpacity
    style.background = `radial-gradient(${mapWidth}px ${mapHeight}px at ${mapX}px ${mapY}px, rgb(12 13 14 / ${shade}) 45%, var(--background) 100%)`
    // The map whole, all that is left of it falls outside the screen: nothing to lay over each picture of the road.
    style.visibility = mapWidth < layouts.drive.mapWidth ? 'visible' : 'hidden'
  }),
)
</script>

<!-- Darkness laid over the map: cheaper than masking a canvas, and the car stands on it. -->
<template>
  <div ref="veil" />
</template>
