<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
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
/** Some app covers the home, or the display is out. */
const covered = computed(() => phase.value === 'off' || phase.value === 'app')
/** The layout leaves room for the car: it does not while rolling. */
const placed = ref(false)
let scene: ReturnType<typeof createCarScene> | undefined

/** The starting animation waits for the car, even for one that will never come. */
function open() {
  try {
    return createCarScene(canvas.value!)
  } catch (error) {
    carReady()
    throw error
  }
}

onMounted(() => {
  const view = open()
  scene = view
  view.paint(preferences.carColour)
  view.writePlate(preferences.plate)
  let started = false
  onLayout(layout => {
    if (started) view.place(layout)
    else void view.start(state.value, layout).finally(carReady)
    started = true
    placed.value = layout.carOpacity > 0
    const { style } = grip.value!
    style.visibility = layout.carOpacity > 0.5 && layout.badge === 0 ? 'visible' : 'hidden'
    style.transform = `translate(${layout.carX}px, ${layout.carY}px) scale(${layout.carScale})`
  })
  // Out of sight, nobody listens: the signals of the car then cost nothing here.
  watch(() => (placed.value && !covered.value ? state.value : null), next => next && view.set(next))
  watch(() => preferences.carColour, view.paint)
  watch(() => preferences.plate, view.writePlate)
  watch(covered, view.rest, { immediate: true })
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
  visibility: hidden;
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
