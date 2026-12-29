<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { readings, readingTime, useReadings } from '../../../car'
import BaseButton from '../../../ui/BaseButton.vue'
import { formatNumber } from '../../../ui/format'
import type { Widget } from '../pages'
import { digitsOf, fitScale, graduations, shareOf, spanText, timeMarks, type Scale } from '../scale'
import { CurvePainter, EDGE, seriesColours, type Lane } from './curve-painter'
import { innerSize } from './frame'

const { widget } = defineProps<{ widget: Widget }>()

const PERIOD_MS = 80
const RESCALE_SECONDS = 1
/** The right edge is a little late, so that the fast signals are always known up to there. */
const DELAY = 0.25
const FOOT = 30
const GAP = 30
/** Below this height, a lane only says how high it goes. */
const LOW = 46
const AXIS = 62
/** Height of a name above its value, and of both on one line. */
const TALL_ENTRY = 72
const ENTRY = 32

const { value: valueOf, history: historyOf } = useReadings()
const seconds = widget.seconds ?? 60
const { width, height } = innerSize(widget)

/** Values of the same unit share a lane and its axis: they are worth comparing. */
const units = [...new Set(widget.keys.map(key => readings[key].unit))]
const heightWith = (gap: number) => (height - FOOT - gap * (units.length - 1)) / units.length
const gap = heightWith(GAP) < LOW ? GAP / 3 : GAP
const laneHeight = heightWith(gap)
const low = laneHeight < LOW
const tall = units.every(unit => laneHeight >= widget.keys.filter(key => readings[key].unit === unit).length * TALL_ENTRY)
const entriesWidth = widget.w < 6 && tall ? 176 : 204
const plot = { width: width - AXIS - entriesWidth, height: height - FOOT }
/** Now, in pixels from the left of the plot. */
const now = plot.width - EDGE
/** The button to resume is only an icon there. */
const narrow = plot.width < 500
const intervals = Math.max(1, Math.floor(laneHeight / 40))
const lanes = units.map((unit, index) => {
  const members = widget.keys.map(key => readings[key]).filter(reading => reading.unit === unit)
  return {
    unit,
    top: index * (laneHeight + gap),
    bounds: { min: Math.min(...members.map(({ min }) => min)), max: Math.max(...members.map(({ max }) => max)) },
    scale: shallowRef<Scale>({ min: 0, max: 1, step: 1 }),
    entries: members.map((reading, rank) => ({ reading, colour: seriesColours[rank]!, value: valueOf(reading.key), history: historyOf(reading.key) })),
  }
})
const marks = timeMarks(seconds)
const drawn = (): Lane[] =>
  lanes.map(({ top, scale, entries }) => ({
    // The canvas starts a little above, for the dots at the very top.
    top: top + EDGE,
    height: laneHeight,
    scale: scale.value,
    series: entries.map(({ history, colour }) => ({ history, colour, filled: entries.length === 1 })),
  }))

const canvas = useTemplateRef('canvas')
let painter: CurvePainter
let current: Lane[] = []
let end = 0
let rescaleAt = 0
let timer: ReturnType<typeof setInterval> | undefined

/** Returns whether an axis changed. */
function rescale() {
  let changed = false
  for (const { entries, scale, bounds } of lanes) {
    const extents = entries.map(({ history }) => history.extent(end - seconds)).filter(extent => extent !== null)
    if (extents.length === 0) continue
    const next = fitScale(Math.min(...extents.map(({ low }) => low)), Math.max(...extents.map(({ high }) => high)), bounds, intervals)
    if (next.min === scale.value.min && next.max === scale.value.max && next.step === scale.value.step) continue
    scale.value = next
    changed = true
  }
  return changed
}

function draw() {
  end = readingTime() - DELAY
  if (end >= rescaleAt) {
    rescaleAt = end + RESCALE_SECONDS
    if (rescale()) {
      current = drawn()
      painter.repaint(current, end)
      return
    }
  }
  painter.slide(current, end)
}

/** Where the finger holds the time still, in pixels from the left of the plot. */
const cursor = ref<number | null>(null)
const cursorTime = computed(() => (cursor.value === null ? 0 : end - (1 - cursor.value / now) * seconds))
const cursorText = computed(() => {
  const ago = (1 - cursor.value! / now) * seconds
  return ago < 60 ? `−${formatNumber(ago, 1)} s` : `−${spanText(Math.round(ago))}`
})
const shownValue = (entry: (typeof lanes)[number]['entries'][number]) => {
  if (cursor.value === null) return entry.value.value as number | null
  const value = entry.history.at(cursorTime.value)
  return Number.isNaN(value) ? null : value
}

const run = () => (timer = setInterval(draw, PERIOD_MS))
function resume() {
  cursor.value = null
  rescaleAt = 0
  painter.repaint(current, readingTime() - DELAY)
  run()
}

const place = (event: PointerEvent | MouseEvent) =>
  (cursor.value = Math.min(now, Math.max(0, event.clientX - (event.currentTarget as HTMLElement).getBoundingClientRect().left)))
/** A tap stops the time. Before that, a finger that slides turns the page. */
function hold(event: MouseEvent) {
  if (cursor.value !== null) return
  clearInterval(timer)
  place(event)
}
function grab(event: PointerEvent) {
  if (cursor.value === null) return
  event.stopPropagation()
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  place(event)
}
function drag(event: PointerEvent) {
  if (cursor.value !== null && event.buttons) place(event)
}

onMounted(() => {
  painter = new CurvePainter(canvas.value!, { width: plot.width, height: plot.height + 2 * EDGE }, seconds)
  current = drawn()
  draw()
  run()
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="curve">
    <template v-for="lane in lanes" :key="lane.unit">
      <div class="axis" :style="{ top: `${lane.top}px`, height: `${laneHeight}px`, width: `${AXIS + plot.width}px` }">
        <div
          v-for="graduation in graduations(lane.scale.value)"
          :key="graduation"
          class="graduation"
          :class="{ zero: graduation === 0 }"
          :style="{ transform: `translateY(${(1 - shareOf(graduation, lane.scale.value)) * laneHeight}px)` }"
        >
          <span v-if="!low || graduation === lane.scale.value.max">{{ formatNumber(graduation, digitsOf(lane.scale.value)) }}</span>
        </div>
      </div>
      <div class="entries" :style="{ top: `${lane.top}px`, height: `${laneHeight}px`, width: `${entriesWidth - 20}px` }">
        <p v-for="entry in lane.entries" :key="entry.reading.key" class="entry" :class="{ tall }" :style="{ minHeight: `${tall ? 0 : ENTRY}px` }">
          <span class="name"><i v-if="lane.entries.length > 1" :style="{ background: entry.colour }" />{{ entry.reading.label }}</span>
          <span class="figure">{{ formatNumber(shownValue(entry), entry.reading.digits) }}<small v-if="tall && shownValue(entry) !== null">{{ lane.unit }}</small></span>
        </p>
      </div>
    </template>

    <div
      class="plot"
      :class="{ held: cursor !== null }"
      :style="{ left: `${AXIS}px`, width: `${plot.width}px`, height: `${plot.height}px` }"
      @click="hold"
      @pointerdown="grab"
      @pointermove="drag"
    >
      <div v-for="mark in marks" :key="mark.text" class="mark" :style="{ left: `${mark.share * now}px` }">
        <span v-show="cursor === null">{{ mark.text }}</span>
      </div>
      <canvas ref="canvas" :style="{ top: `${-EDGE}px`, height: `${plot.height + 2 * EDGE}px` }" />
      <template v-if="cursor !== null">
        <div class="cursor" :style="{ transform: `translateX(${cursor}px)` }"><span :class="{ left: cursor > plot.width / 2 }">{{ cursorText }}</span></div>
        <template v-for="lane in lanes" :key="lane.unit">
          <template v-for="entry in lane.entries" :key="entry.reading.key">
            <i
              v-if="shownValue(entry) !== null"
              class="dot"
              :style="{ background: entry.colour, transform: `translate(${cursor}px, ${lane.top + (1 - shareOf(shownValue(entry)!, lane.scale.value)) * laneHeight}px)` }"
            />
          </template>
        </template>
      </template>
    </div>
    <BaseButton v-if="cursor !== null" class="resume" :style="{ left: `${AXIS + 12}px`, transform: `translateX(${cursor > now / 2 ? 0 : plot.width - (narrow ? 96 : 222)}px)` }" :icon="Play" label="Reprendre" :icon-only="narrow" active @click="resume" />
  </div>
</template>

<style scoped>
.curve {
  position: relative;
  height: 100%;
}
.axis,
.entries,
.plot,
.mark,
.cursor,
.dot,
.resume {
  position: absolute;
}
.graduation {
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
}
.graduation::after {
  content: '';
  position: absolute;
  inset: 0 0 auto 62px;
  height: 1px;
  background: var(--line);
}
.graduation.zero::after {
  background: #4a4d52;
}
.graduation span {
  position: absolute;
  top: -12px;
  right: calc(100% - 50px);
  font-size: 20px;
  line-height: 24px;
  color: var(--text-dim);
}
.entries {
  right: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
}
.entry {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  white-space: nowrap;
}
.tall {
  display: block;
}
.tall + .tall {
  margin-top: 8px;
}
.name {
  display: block;
  overflow: hidden;
  font-size: var(--type-caption);
  color: var(--text-dim);
  text-overflow: ellipsis;
}
.name i {
  display: inline-block;
  width: 16px;
  height: 4px;
  margin-right: 8px;
  border-radius: 2px;
  vertical-align: 5px;
}
.figure {
  font-size: 24px;
  font-weight: 500;
}
.tall .figure {
  font-size: 40px;
  line-height: 44px;
}
small {
  margin-left: 6px;
  font-size: var(--type-caption);
  font-weight: 400;
  color: var(--text-dim);
}
.plot {
  top: 0;
}
.held {
  touch-action: none;
}
canvas {
  position: absolute;
  left: 0;
  width: 100%;
}
.mark {
  top: 0;
  bottom: 0;
  width: 1px;
  background: var(--line);
}
.mark span {
  position: absolute;
  top: 100%;
  margin-top: 6px;
  font-size: 20px;
  line-height: 24px;
  color: var(--text-dim);
  white-space: nowrap;
  transform: translateX(-50%);
}
.mark:first-child span {
  transform: none;
}
.cursor {
  top: 0;
  bottom: 0;
  left: -1px;
  width: 2px;
  background: var(--amber);
}
.cursor span {
  position: absolute;
  top: 100%;
  left: 0;
  margin-top: 6px;
  font-size: 22px;
  line-height: 24px;
  font-weight: 500;
  color: var(--amber);
  white-space: nowrap;
}
.cursor .left {
  right: 0;
  left: auto;
}
.dot {
  top: -7px;
  left: -7px;
  width: 14px;
  height: 14px;
  border: 2px solid var(--background);
  border-radius: 50%;
}
.resume {
  top: 0;
}
</style>
