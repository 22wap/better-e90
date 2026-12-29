<script setup lang="ts">
import { computed } from 'vue'
import { useBattery, useConsumption, useCoolant, useFuel, useOil, useTrip, useTurbo } from '../car'
import type { HomeMode } from '../stage/layouts'
import { useStage } from '../stage/stage'
import type { Digits } from '../ui/format'
import ReadingValue from '../ui/ReadingValue.vue'
import { useSteadyRpm } from './steady-rpm'

type Name = 'rpm' | 'coolant' | 'oil' | 'boost' | 'litres' | 'range' | 'average' | 'distance' | 'voltage'
type Reading = { label: string; value: number | null; unit: string; digits?: Digits; warn?: boolean }

const { mode } = useStage()
const rpm = useSteadyRpm()
const { temperature: coolant } = useCoolant()
const { temperature: oil } = useOil()
const { boost } = useTurbo()
const { litres, range, reserve } = useFuel()
const { average } = useConsumption()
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
  distance: { label: 'Trajet', value: distance.value, unit: 'km', digits: 1 },
  voltage: { label: 'Batterie', value: voltage.value, unit: 'V', digits: 1 },
}))

/** Who shows in each mode, from where and how far apart (px). Fuel and range stand by the parked car, turbo means nothing there. */
const places: Record<HomeMode, { names: Name[]; from: number; step: number }> = {
  showroom: { names: ['coolant', 'oil', 'voltage', 'average', 'distance'], from: 128, step: 363 },
  split: { names: ['coolant', 'oil', 'boost', 'litres', 'range', 'average', 'distance', 'voltage'], from: 128, step: 227 },
  guide: { names: ['rpm', 'range', 'average'], from: 336, step: 168 },
}

const slot = (mode: HomeMode, name: Name) => places[mode].from + places[mode].names.indexOf(name) * places[mode].step

const isShown = (name: Name) => places[mode.value].names.includes(name)

function place(name: Name) {
  // One that leaves fades where it stands in its own mode.
  const own = places.split.names.includes(name) ? 'split' : 'guide'
  return { transform: `translateX(${slot(isShown(name) ? mode.value : own, name)}px)` }
}
</script>

<template>
  <div class="strip">
    <ReadingValue
      v-for="(reading, name) in readings"
      :key="name"
      v-bind="reading"
      class="reading glides"
      :class="{ absent: !isShown(name) }"
      :style="place(name)"
    />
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
