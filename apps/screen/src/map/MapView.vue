<script setup lang="ts">
import { useTemplateRef } from 'vue'
import DangerCredit from '../danger/DangerCredit.vue'
import { useMapView } from './use-map-view'

const container = useTemplateRef('container')
const marker = useTemplateRef('marker')
const horizon = useTemplateRef('horizon')
const { beside, estimated, heading, located, credited, press, drag, lift } = useMapView(container, marker, horizon)
</script>

<template>
  <div
    class="map"
    :class="{ beside }"
    @pointerdown="press"
    @pointermove="drag"
    @pointerup="lift"
    @pointercancel="lift"
    @pointerleave="lift"
    @contextmenu.prevent
  >
    <div ref="container" class="canvas" />
    <div ref="horizon" class="horizon" />
    <svg v-show="located" ref="marker" class="marker" :class="{ estimated }" viewBox="-60 -60 120 120">
      <circle class="halo" r="56" />
      <circle class="disc" r="33" />
      <circle v-if="heading === null" class="arrow" r="9" />
      <path v-else class="arrow" d="M0 -20 L14.5 15 L0 7.5 L-14.5 15 Z" />
    </svg>
    <p v-show="credited" class="credit">© OpenStreetMap<DangerCredit /></p>
  </div>
</template>

<style scoped>
.map {
  overflow: hidden;
  background: var(--background);
  touch-action: none;
}
.beside .canvas {
  pointer-events: none;
}
.canvas {
  position: absolute;
  inset: 0;
  cursor: grab;
}
/* All it needs from the style sheet of MapLibre. */
.canvas :deep(canvas) {
  position: absolute;
  inset: 0;
}
/* The far end of the road melts into the dark. */
.horizon {
  position: absolute;
  inset: 0 0 auto;
  height: 260px;
  background: linear-gradient(var(--background) 8%, transparent);
  pointer-events: none;
}
.marker {
  position: absolute;
  top: -60px;
  left: -60px;
  width: 120px;
  height: 120px;
  pointer-events: none;
  will-change: transform;
}
.halo {
  fill: none;
  stroke: var(--amber);
  stroke-width: 1.5;
  stroke-dasharray: 3 5;
  opacity: 0.45;
}
.disc {
  fill: var(--background);
  stroke: var(--amber);
  stroke-width: 2.5;
}
.arrow {
  fill: var(--amber);
}
.estimated .disc {
  stroke-dasharray: 6 6;
}
.estimated .arrow {
  opacity: 0.5;
}
.credit {
  position: absolute;
  right: 24px;
  bottom: 12px;
  font-size: 20px;
  color: var(--text-dim);
  opacity: 0.7;
  pointer-events: none;
}
</style>
