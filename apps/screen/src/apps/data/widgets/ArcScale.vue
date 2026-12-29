<script setup lang="ts">
import type { Reading } from '../../../car'
import { formatNumber } from '../../../ui/format'
import { longestText } from '../reading-text'
import { fittingSize } from './frame'

/** All positions are shares of the arc, from 0 to 1. */
const { width, height, reading, known } = defineProps<{
  width: number
  height: number
  /** Where the fill starts: zero. */
  from: number
  at: number
  target: number | null
  zones: readonly { from: number; to: number }[]
  care: boolean
  known: boolean
  reading: Reading
}>()

const SWEEP = 240
const TRACK = 14
const ZONE_GAP = 14
/** The arc goes below its centre by half its radius. */
const radius = Math.min((width - TRACK) / 2, (height - TRACK) / 1.5) - ZONE_GAP
const centre = { x: width / 2, y: (height - 1.5 * radius - ZONE_GAP) / 2 + radius + ZONE_GAP / 2 }
const size = fittingSize(longestText(reading), radius * 1.35, radius * 0.62)

const point = (share: number, distance: number) => {
  const angle = ((share * SWEEP - 90 - SWEEP / 2) * Math.PI) / 180
  return `${centre.x + distance * Math.cos(angle)} ${centre.y + distance * Math.sin(angle)}`
}
const arc = (from: number, to: number, distance: number) =>
  `M${point(from, distance)}A${distance} ${distance} 0 ${(to - from) * SWEEP > 180 ? 1 : 0} 1 ${point(to, distance)}`
const track = arc(0, 1, radius)
const end = (value: number) => formatNumber(value, value % 1 ? 1 : 0)
</script>

<template>
  <div class="arc" :style="{ height: `${height}px` }">
    <svg :width :height aria-hidden="true">
      <path class="track" :d="track" :stroke-width="TRACK" />
      <path v-for="zone in zones" :key="zone.from" class="zone" :d="arc(zone.from, zone.to, radius + ZONE_GAP)" />
      <path
        v-if="at !== from"
        class="fill"
        :class="{ care }"
        :d="track"
        :stroke-width="TRACK"
        pathLength="1"
        :stroke-dasharray="`0 ${Math.min(at, from)} ${Math.abs(at - from)} 2`"
      />
      <path
        v-if="target !== null"
        class="target"
        :d="`M${centre.x} ${centre.y - radius - TRACK}V${centre.y - radius + TRACK}`"
        :style="{ transform: `rotate(${(target - 0.5) * SWEEP}deg)`, transformOrigin: `${centre.x}px ${centre.y}px` }"
      />
    </svg>
    <p class="figure" :class="{ caring: care }" :style="{ top: `${centre.y - size * 0.62}px`, fontSize: `${size}px` }"><slot /></p>
    <p class="unit" :style="{ top: `${centre.y + size * 0.42}px` }">{{ known ? reading.unit : '' }}</p>
    <p v-if="radius > 110" class="ends" :style="{ top: `${centre.y + radius / 2 - 16}px`, width: `${radius * 1.73 - 2 * TRACK}px` }"><span>{{ end(reading.min) }}</span><span>{{ end(reading.max) }}</span></p>
  </div>
</template>

<style scoped>
.arc {
  position: relative;
}
svg {
  position: absolute;
  overflow: visible;
}
path {
  fill: none;
}
.track {
  stroke: var(--line);
}
.fill {
  stroke: var(--text);
}
.care {
  stroke: var(--amber);
}
.zone {
  stroke: var(--red);
  stroke-width: 4;
}
.target {
  stroke: var(--amber);
  stroke-width: 5;
}
.figure,
.unit {
  position: absolute;
  width: 100%;
  text-align: center;
}
.figure {
  font-weight: 500;
  line-height: 1.1;
}
.caring {
  color: var(--amber);
}
.unit {
  color: var(--text-dim);
}
.ends {
  position: absolute;
  left: 50%;
  display: flex;
  justify-content: space-between;
  font-size: 20px;
  line-height: 24px;
  color: var(--text-dim);
  transform: translateX(-50%);
}
</style>
