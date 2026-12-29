<script setup lang="ts">
import { computed, type Ref } from 'vue'
import { heldWhile, useBattery, useConsumption, useCoolant, useFuel, useOil, useTrip, useTurbo } from '../car'
import { useStage } from '../stage/stage'
import { formatNumber, type Digits } from '../ui/format'
import ReadingValue from '../ui/ReadingValue.vue'
import { useSteadyRpm } from './steady-rpm'

const { enlarged } = defineProps<{ /** Along the road: a second row under the first. */ enlarged: boolean }>()

const { mode } = useStage()
const { litres, range, reserve } = useFuel()
const { average, now: instant } = useConsumption()

type Name = 'rpm' | 'coolant' | 'oil' | 'boost' | 'litres' | 'range' | 'average' | 'instant' | 'distance' | 'voltage'
type Value = Readonly<Ref<number | null>>
/** Each reading redraws alone, when its text changes, and only while it shows. */
const reading = (name: Name, value: Value, digits: Digits = 0) =>
  heldWhile(
    () => !slot(board.value, name),
    () => formatNumber(value.value, digits),
  )
const warn = computed(() => reserve.value === true)

const ROW_HEIGHT = 80

/** Who shows, row by row, from where and how far apart (px). Fuel and range stand by the parked car, turbo means nothing there. */
const boards = {
  showroom: { rows: [['oil', 'coolant', 'voltage', 'average', 'distance']], from: 128, step: 363 },
  split: { rows: [['oil', 'coolant', 'boost', 'litres', 'range', 'average', 'distance', 'voltage']], from: 128, step: 227 },
  drive: { rows: [['rpm', 'range', 'average']], from: 336, step: 161 },
  enlarged: { rows: [['rpm', 'range', 'average'], ['oil', 'coolant', 'instant']], from: 450, step: 156 },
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

const readings = {
  rpm: { label: 'Régime', text: reading('rpm', useSteadyRpm()), unit: 'tr/min' },
  coolant: { label: 'Eau', text: reading('coolant', useCoolant().temperature), unit: '°C' },
  oil: { label: 'Huile', text: reading('oil', useOil().temperature), unit: '°C' },
  boost: { label: 'Turbo', text: reading('boost', useTurbo().boost, 1), unit: 'bar' },
  litres: { label: 'Carburant', text: reading('litres', litres, 1), unit: 'L', warn },
  range: { label: 'Autonomie', text: reading('range', range), unit: 'km', warn },
  average: { label: 'Moyenne', text: reading('average', average, 1), unit: 'L/100 km' },
  // Whole litres: it follows the foot, a decimal would only flicker.
  instant: { label: 'Instantanée', text: reading('instant', instant), unit: 'L/100 km' },
  distance: { label: 'Trajet', text: reading('distance', useTrip().distance, 1), unit: 'km' },
  voltage: { label: 'Batterie', text: reading('voltage', useBattery().voltage, 1), unit: 'V' },
}

const placed = computed(() =>
  (Object.keys(readings) as Name[]).map(name => {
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
