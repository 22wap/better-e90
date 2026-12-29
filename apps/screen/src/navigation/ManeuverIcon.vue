<script setup lang="ts">
import { computed } from 'vue'
import type { Maneuver, Step } from './types'

/**
 * One drawing per manoeuvre, on a 96 px square. The road one comes from is off-white, the way to take amber,
 * and the roads left aside grey. Those to the left are the mirror of those to the right.
 */
type Drawing = { from: string; go: string; aside?: string; /** Tip of the arrow, where it points (0 is up, clockwise), and its size. */ head?: [x: number, y: number, angle: number, size?: number] }

const { step } = defineProps<{
  step: Pick<Step, 'maneuver' | 'exit' | 'turn'>
  /** Too small for the number of the exit to be read. */
  small?: boolean
}>()

const right = {
  slight: { from: 'M36 88V58', go: 'M36 58Q36 47 44 39L69 14', head: [70, 13, 45] },
  square: { from: 'M30 88V52', go: 'M30 52Q30 36 46 36H82', head: [84, 36, 90] },
  sharp: { from: 'M30 88V38', go: 'M30 38C30 18 44 18 52 28L73 57', head: [74, 59, 144] },
  keep: { from: 'M48 88V64', aside: 'M48 64Q48 52 40 44L20 24', go: 'M48 64Q48 52 56 44L77 23', head: [78, 22, 45] },
} satisfies Record<string, Drawing>

const drawings: Record<Exclude<Maneuver, 'roundabout'>, Drawing & { mirrored?: boolean }> = {
  depart: { from: 'M36 80H60', go: 'M48 64V14', head: [48, 12, 0] },
  straight: { from: 'M48 88V60', go: 'M48 60V14', head: [48, 12, 0] },
  slightRight: right.slight,
  right: right.square,
  sharpRight: right.sharp,
  keepRight: right.keep,
  slightLeft: { ...right.slight, mirrored: true },
  left: { ...right.square, mirrored: true },
  sharpLeft: { ...right.sharp, mirrored: true },
  keepLeft: { ...right.keep, mirrored: true },
  uTurn: { from: 'M68 88V40', go: 'M68 40C68 12 28 12 28 40V74', head: [28, 76, 180] },
  merge: { from: 'M74 88C74 66 42 68 42 46', aside: 'M42 88V62', go: 'M42 46V14', head: [42, 12, 0] },
  exit: { from: 'M32 88V60', aside: 'M32 60V12', go: 'M32 60C32 44 50 42 70 26', head: [72, 24, 52] },
  arrive: { from: 'M48 88V54', go: 'M48 50A17 17 0 1 0 48 16A17 17 0 1 0 48 50' },
}

const CENTRE = { x: 48, y: 49 }
const RING = 18
const TIP = 42

/** Driven anticlockwise from the bottom. Without a known angle, the exit number gives the usual cross. */
function roundabout({ exit, turn }: Pick<Step, 'exit' | 'turn'>): Drawing {
  // Nearly back where one comes from: only the first exits can be on the right.
  const known = turn !== null && turn > 100 && (exit ?? 0) > 2 ? -150 : turn
  const angle = Math.min(150, Math.max(-150, known ?? [90, 0, -90][(exit ?? 2) - 1] ?? -150))
  const at = (radius: number) => {
    const radians = (angle * Math.PI) / 180
    return [CENTRE.x + radius * Math.sin(radians), CENTRE.y - radius * Math.cos(radians)] as const
  }
  const [x, y] = at(RING)
  const [tipX, tipY] = at(TIP)
  return {
    from: `M48 92V${CENTRE.y + RING}`,
    aside: `M${x} ${y}A${RING} ${RING} 0 ${angle > 0 ? 1 : 0} 0 48 ${CENTRE.y + RING}`,
    go: `M48 ${CENTRE.y + RING}A${RING} ${RING} 0 ${angle > 0 ? 0 : 1} 0 ${x} ${y}L${tipX} ${tipY}`,
    head: [tipX, tipY, angle, 0.8],
  }
}

const drawing = computed<Drawing & { mirrored?: boolean }>(() => (step.maneuver === 'roundabout' ? roundabout(step) : drawings[step.maneuver]))
</script>

<template>
  <svg viewBox="0 0 96 96" aria-hidden="true">
    <g :transform="drawing.mirrored ? 'matrix(-1 0 0 1 96 0)' : undefined">
      <path v-if="drawing.aside" class="aside" :d="drawing.aside" />
      <path :d="drawing.from" />
      <path class="go" :d="drawing.go" />
      <path v-if="drawing.head" class="go" d="M-13 13L0 0L13 13" :transform="`translate(${drawing.head[0]} ${drawing.head[1]}) rotate(${drawing.head[2]}) scale(${drawing.head[3] ?? 1})`" />
    </g>
    <circle v-if="step.maneuver === 'arrive'" class="dot" cx="48" cy="33" r="5" />
    <text v-if="step.maneuver === 'roundabout' && step.exit && !small" x="48" y="56.5">{{ step.exit }}</text>
  </svg>
</template>

<style scoped>
svg {
  display: block;
  flex: none;
}
path {
  fill: none;
  stroke: var(--text);
  stroke-width: 7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.aside {
  stroke: #54585f;
}
.go {
  stroke: var(--amber);
}
.dot {
  fill: var(--amber);
}
text {
  fill: var(--text);
  font-size: 21px;
  font-weight: 600;
  text-anchor: middle;
}
</style>
