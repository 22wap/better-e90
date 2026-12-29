<script setup lang="ts">
import { RotateCcw } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import { readingTime, useReadings } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import { formatNumber } from '../../../ui/format'
import { circleKeys, type Widget } from '../pages'
import { onBeat } from './beat'
import { LIVE_COLOUR, seriesColours } from './curve-painter'
import { innerSize } from './frame'

const { widget } = defineProps<{ widget: Widget }>()

const GRAVITY = 9.81
const TRAIL_SECONDS = 4
/** Radius of the drawing, in g: the best tyres on a dry road stay inside. */
const FULL = 1

const { history } = useReadings()
const [long, lateral] = circleKeys.map(history) as [ReturnType<typeof history>, ReturnType<typeof history>]

const { width, height } = innerSize(widget)
const radius = Math.floor(Math.min((height - 72) / 2, (width - 180) / 2))
const centre = { x: width / 2, y: height / 2 }
const side = 2 * radius + 24

/** In g, null while nothing is known. */
type Peaks = { ahead: number | null; braking: number | null; left: number | null; right: number | null }
const peaks = shallowRef<Peaks>({ ahead: null, braking: null, left: null, right: null })
const inG = (value: number) => (Number.isNaN(value) ? null : Math.max(0, value) / GRAVITY)

function readPeaks() {
  const next = { ahead: inG(long.highest), braking: inG(-long.lowest), left: inG(lateral.highest), right: inG(-lateral.lowest) }
  if ((Object.keys(next) as (keyof Peaks)[]).some(side => next[side] !== peaks.value[side])) peaks.value = next
}
function forget() {
  long.forgetPeaks()
  lateral.forgetPeaks()
  readPeaks()
}

/** The driver's limits so far: a quarter of an ellipse between two neighbours. */
function reach({ ahead, braking, left, right }: Peaks) {
  const [up, down, west, east] = [ahead, braking, left, right].map(value => (Math.min(FULL, value ?? 0) / FULL) * radius) as [number, number, number, number]
  return `M0 ${-up}A${east} ${up} 0 0 1 ${east} 0A${east} ${down} 0 0 1 0 ${down}A${west} ${down} 0 0 1 ${-west} 0A${west} ${up} 0 0 1 0 ${-up}`
}

const canvas = useTemplateRef('canvas')
let stop = () => {}
let drawnAt = -Infinity

function draw() {
  const now = readingTime()
  const changedAt = Math.max(long.end ? long.time(long.end - 1) : 0, lateral.end ? lateral.time(lateral.end - 1) : 0)
  // Still for longer than the trail: the picture is already the right one.
  if (changedAt + TRAIL_SECONDS < drawnAt) return
  drawnAt = now
  readPeaks()

  const density = devicePixelRatio
  const context = canvas.value!.getContext('2d')!
  context.setTransform(density, 0, 0, density, (side / 2) * density, (side / 2) * density)
  context.clearRect(-side / 2, -side / 2, side, side)
  // Seen from above: ahead is up, and a left bend pushes the point to the left.
  const place = (time: number) => {
    const x = -lateral.at(time) / GRAVITY / FULL
    const y = -long.at(time) / GRAVITY / FULL
    const beyond = Math.max(1, Math.hypot(x, y))
    return { x: (x / beyond) * radius, y: (y / beyond) * radius }
  }
  context.strokeStyle = seriesColours[0]
  context.lineWidth = 4
  let before = place(now - TRAIL_SECONDS)
  for (let ago = TRAIL_SECONDS - 0.1; ago > -0.05; ago -= 0.1) {
    const next = place(now - ago)
    context.globalAlpha = 0.75 * (1 - ago / TRAIL_SECONDS) ** 1.5
    context.beginPath()
    context.moveTo(before.x, before.y)
    context.lineTo(next.x, next.y)
    context.stroke()
    before = next
  }
  context.globalAlpha = 1
  if (Number.isNaN(before.x) || Number.isNaN(before.y)) return
  context.fillStyle = LIVE_COLOUR
  context.beginPath()
  context.arc(before.x, before.y, 10, 0, 7)
  context.fill()
}

onMounted(() => {
  canvas.value!.width = canvas.value!.height = side * devicePixelRatio
  draw()
  stop = onBeat(draw)
})
onBeforeUnmount(() => stop())
</script>

<template>
  <BaseButton class="corner" :icon="RotateCcw" label="Remettre à zéro" icon-only quiet @click="forget" />
  <div class="circle" :style="{ width: `${width}px`, height: `${height}px` }">
    <svg :width :height aria-hidden="true">
      <g :transform="`translate(${centre.x} ${centre.y})`">
        <circle :r="radius" />
        <circle :r="radius / 2" />
        <path :d="`M${-radius} 0H${radius}M0 ${-radius}V${radius}`" />
        <path class="reach" :d="reach(peaks)" />
        <text :x="radius * 0.72" :y="radius * 0.72 + 22">1 g</text>
      </g>
    </svg>
    <canvas ref="canvas" :style="{ left: `${centre.x - side / 2}px`, top: `${centre.y - side / 2}px`, width: `${side}px`, height: `${side}px` }" />
    <p class="peak" :style="{ top: `${centre.y - radius - 38}px` }"><b>{{ formatNumber(peaks.ahead, 2) }}</b>accélère</p>
    <p class="peak" :style="{ top: `${centre.y + radius + 4}px` }"><b>{{ formatNumber(peaks.braking, 2) }}</b>freine</p>
    <p class="peak beside" :style="{ top: `${centre.y - 32}px`, right: `${width - centre.x + radius + 14}px` }"><b>{{ formatNumber(peaks.left, 2) }}</b>gauche</p>
    <p class="peak beside" :style="{ top: `${centre.y - 32}px`, left: `${centre.x + radius + 14}px` }"><b>{{ formatNumber(peaks.right, 2) }}</b>droite</p>
  </div>
</template>

<style scoped>
/* From the top of the widget: only the corners of the circle meet its title. */
.circle {
  position: absolute;
  top: 16px;
}
svg,
canvas {
  position: absolute;
}
circle,
path {
  fill: none;
  stroke: #3a3d42;
  stroke-width: 1.5;
}
.reach {
  fill: rgb(242 239 233 / 0.07);
  stroke: var(--text-dim);
  stroke-width: 2;
}
text {
  font-size: 20px;
  fill: var(--text-dim);
}
.peak {
  position: absolute;
  left: 0;
  right: 0;
  line-height: 34px;
  font-size: var(--type-caption);
  color: var(--text-dim);
  text-align: center;
}
.peak b {
  margin-right: 8px;
  font-size: 28px;
  font-weight: 500;
  color: var(--text);
}
.beside {
  left: auto;
  right: auto;
  line-height: 30px;
}
.beside b {
  display: block;
  margin: 0;
}
</style>
