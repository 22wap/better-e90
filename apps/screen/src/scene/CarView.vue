<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { createCarScene } from './car-scene'
import { useSceneState } from './use-scene-state'

const RADIANS_PER_PIXEL = 0.006

const canvas = useTemplateRef('canvas')
const grip = useTemplateRef('grip')
const state = useSceneState()
const preferences = usePreferences()
const { phase, mode, onLayout, carReady } = useStage()
let scene: ReturnType<typeof createCarScene> | undefined

onMounted(() => {
  const view = createCarScene(canvas.value!, carReady)
  scene = view
  view.paint(preferences.carColour)
  let started = false
  onLayout(layout => {
    if (started) view.place(layout)
    else void view.start(state.value, layout)
    started = true
    const { style } = grip.value!
    style.visibility = layout.carOpacity > 0.5 && layout.badge === 0 ? 'visible' : 'hidden'
    style.transform = `translate(${layout.carX}px, ${layout.carY}px) scale(${layout.carScale})`
  })
  watch(state, view.set)
  watch(() => preferences.carColour, view.paint)
  watch(phase, now => view.rest(now === 'off' || now === 'app'), { immediate: true })
  watch(mode, view.recentre)
})

onBeforeUnmount(() => scene?.dispose())

function drag(event: PointerEvent) {
  if (event.buttons) scene?.turn(-event.movementX * RADIANS_PER_PIXEL, event.movementY * RADIANS_PER_PIXEL)
}
</script>

<!-- Only the grip, laid over the car, takes the finger: the rest of the screen belongs to the map. -->
<template>
  <div>
    <canvas ref="canvas" />
    <div
      ref="grip"
      class="grip"
      @pointerdown="grip!.setPointerCapture($event.pointerId)"
      @pointermove="drag"
      @pointerup="scene?.release()"
      @pointercancel="scene?.release()"
    />
  </div>
</template>

<style scoped>
canvas {
  display: block;
  width: 1920px;
  height: 720px;
  opacity: 0;
}
.grip {
  position: absolute;
  inset: -190px auto auto -380px;
  width: 760px;
  height: 380px;
  pointer-events: auto;
  touch-action: none;
}
</style>
