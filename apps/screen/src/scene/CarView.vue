<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { createCarScene } from './car-scene'
import { useSceneState } from './use-scene-state'

const RADIANS_PER_PIXEL = 0.006

const canvas = useTemplateRef('canvas')
const state = useSceneState()
let view: ReturnType<typeof createCarScene> | undefined
let resizing: ResizeObserver | undefined

onMounted(() => {
  const element = canvas.value!
  view = createCarScene(element)
  resizing = new ResizeObserver(() => view!.resize(element.clientWidth, element.clientHeight))
  resizing.observe(element)
  watch(state, next => view!.set(next), { immediate: true })
})

onBeforeUnmount(() => {
  resizing?.disconnect()
  view?.dispose()
})

function drag(event: PointerEvent) {
  if (event.buttons) view?.turn(-event.movementX * RADIANS_PER_PIXEL, event.movementY * RADIANS_PER_PIXEL)
}
</script>

<template>
  <canvas ref="canvas" @pointerdown="canvas!.setPointerCapture($event.pointerId)" @pointermove="drag" />
</template>

<style scoped>
canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}
</style>
