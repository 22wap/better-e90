<script setup lang="ts">
import { computed } from 'vue'
import { useBattery, useConsumption, useCoolant, useFuel, useOil, useTrip, useTurbo } from '../car'
import { useStage } from '../stage/stage'
import type { Digits } from '../ui/format'
import ReadingValue from '../ui/ReadingValue.vue'
import { useSteadyRpm } from './steady-rpm'

type Name = 'rpm' | 'coolant' | 'oil' | 'boost' | 'litres' | 'range' | 'average' | 'instant' | 'distance' | 'voltage'
type Reading = { label: string; value: number | null; unit: string; digits?: Digits; warn?: boolean }

const { enlarged } = defineProps<{ /** Along the road: a second row under the first. */ enlarged: boolean }>()

const { mode } = useStage()
const rpm = useSteadyRpm()
const { temperature: coolant } = useCoolant()
const { temperature: oil } = useOil()
const { boost } = useTurbo()
const { litres, range, reserve } = useFuel()
const { average, now: instant } = useConsumption()
const { distance } = useTrip()
const { voltage } = useBattery()

const readings = computed<Record<Name, Reading>>(() => ({
  rpm: { label: 'Régime', value: rpm.value, unit: 'tr/min' },
  coolant: { label: 'Eau', value: coolant.value, unit: '°C' },
  oil: { label: 'Huile', value: oil.value, unit: '°C' },
  boost: { label: 'Turbo', value: boost.value, unit: 'bar', digits: 1 },
  litres: { label: 'Carburant', value: litres.value, unit: 'L', digits: 1, warn: reserve.value === true },
  range: { label: 'Autonomie', value: range.value, unit: 'km', warn: reserve.value === true },
  average: { label: 'Moyenne', value: average.value, unit: 'L/100 km', digits: 1 },
  // Whole litres: it follows the foot, a decimal would only flicker.
  instant: { label: 'Instantanée', value: instant.value, unit: 'L/100 km' },
  distance: { label: 'Trajet', value: distance.value, unit: 'km', digits: 1 },
  voltage: { label: 'Batterie', value: voltage.value, unit: 'V', digits: 1 },
}))

const ROW_HEIGHT = 80

/** Who shows, row by row, from where and how far apart (px). Fuel and range stand by the parked car, turbo means nothing there. */
const boards = {
  showroom: { rows: [['coolant', 'oil', 'voltage', 'average', 'distance']], from: 128, step: 363 },
  split: { rows: [['coolant', 'oil', 'boost', 'litres', 'range', 'average', 'distance', 'voltage']], from: 128, step: 227 },
  drive: { rows: [['rpm', 'range', 'average']], from: 336, step: 168 },
  enlarged: { rows: [['rpm', 'range', 'average'], ['oil', 'coolant', 'instant']], from: 456, step: 156 },
  plan: { rows: [], from: 0, step: 0 },
} satisfies Record<string, { rows: Name[][]; from: number; step: number }>
type Board = keyof typeof boards

const board = computed<Board>(() => (mode.value === 'drive' && enlarged ? 'enlarged' : mode.value))

/** The last row stands on the rev line, the others above it. */
function slot(board: Board, name: Name) {
  const { rows, from, step }: { rows: Name[][]; from: number; step: number } = boards[board]
  const row = rows.findIndex(names => names.includes(name))
  return row === -1 ? null : { x: from + rows[row]!.indexOf(name) * step, y: (row + 1 - rows.length) * ROW_HEIGHT }
}

/** Where a reading that does not show waits to come back: under the edge when a touch would raise it, otherwise in its own mode. */
function waiting(name: Name) {
  const raised = slot('enlarged', name)
  if (board.value === 'drive' && raised) return { ...raised, y: ROW_HEIGHT }
  return slot('split', name) ?? raised!
}

const placed = computed(() =>
  (Object.keys(readings.value) as Name[]).map(name => {
    const shown = slot(board.value, name)
    const { x, y } = shown ?? waiting(name)
    return { name, absent: !shown, style: { transform: `translate(${x}px, ${y}px)` } }
  }),
)
</script>

<template>
  <div class="strip">
    <ReadingValue v-for="{ name, absent, style } in placed" :key="name" v-bind="readings[name]" class="reading glides" :class="{ absent }" :style="style" />
  </div>
</template>

<style scoped>
.strip {
  position: absolute;
  inset: auto 0 var(--rev-height);
  height: var(--strip-height);
}
.reading {
  position: absolute;
  top: 9px;
  left: 0;
  line-height: 1;
}
</style>
