<script setup lang="ts">
import { computed } from 'vue'
import {
  useAlerts,
  useBattery,
  useCar,
  useConsumption,
  useCoolant,
  useDoors,
  useEngine,
  useFuel,
  useGear,
  useIgnition,
  useOil,
  useSpeed,
  useTrip,
  useTurbo,
  useWindows,
  type Opening,
  type WindowName,
} from '../car'
import { DASH, formatNumber } from '../ui/format'
import ReadingValue from '../ui/ReadingValue.vue'
import SeverityMark from '../ui/SeverityMark.vue'

const openingNames: Record<Opening, string> = {
  frontLeft: 'Porte conducteur',
  frontRight: 'Porte passager',
  rearLeft: 'Porte arrière gauche',
  rearRight: 'Porte arrière droite',
  bonnet: 'Capot',
  boot: 'Coffre',
}
const windowNames: Record<WindowName, string> = {
  frontLeft: 'Vitre conducteur',
  frontRight: 'Vitre passager',
  rearLeft: 'Vitre arrière gauche',
  rearRight: 'Vitre arrière droite',
}
const MAX_OPEN = 4

const { status } = useCar()
const { awake } = useIgnition()
const { displayed: speed } = useSpeed()
const { gear } = useGear()
const { rpm } = useEngine()
const { temperature: coolant } = useCoolant()
const { temperature: oil } = useOil()
const { boost } = useTurbo()
const { litres, range, reserve } = useFuel()
const { average } = useConsumption()
const { distance } = useTrip()
const { voltage } = useBattery()
const { list: alerts } = useAlerts()
const { open: openDoors } = useDoors()
const windows = useWindows()

/** The last digit would only flicker. */
const steadyRpm = computed(() => (rpm.value === null ? null : Math.round(rpm.value / 10) * 10))
const notice = computed(() => {
  if (status.value === 'incompatible') return { title: 'Boîtier incompatible', detail: 'Le boîtier et l’écran n’ont pas la même version.' }
  if (status.value === 'connecting') return { title: 'Pas de liaison avec la voiture', detail: 'Nouvel essai toutes les secondes.' }
  return awake.value ? null : { title: 'Voiture endormie', detail: 'Les valeurs reviennent dès qu’elle se réveille.' }
})
const worst = computed(() => alerts.value?.[0] ?? null)
const others = computed(() => (alerts.value?.length ?? 0) - 1)
const open = computed(() => [
  ...openDoors.value.map(name => openingNames[name]),
  ...(Object.keys(windowNames) as WindowName[]).filter(name => windows[name].value).map(name => windowNames[name]),
])
</script>

<template>
  <div class="instruments">
    <div class="corner">
      <div class="drive">
        <p class="speed">{{ formatNumber(speed) }}</p>
        <div class="beside">
          <p class="gear">{{ gear ?? DASH }}</p>
          <p class="unit">km/h</p>
        </div>
        <p class="rpm">{{ formatNumber(steadyRpm) }}<span class="unit">tr/min</span></p>
      </div>

      <div class="around">
        <p v-if="worst" class="alert">
          <SeverityMark :severity="worst.severity" />
          <span class="alert-name">{{ worst.label ?? `Alerte n° ${worst.number}` }}</span>
          <span v-if="others > 0" class="others">+{{ others }}</span>
        </p>
        <p v-for="(name, index) in open.slice(0, MAX_OPEN)" :key="name" class="open">
          <span v-if="index === 0" class="opened">Ouvert</span>{{ name }}<span v-if="index === MAX_OPEN - 1 && open.length > MAX_OPEN" class="others">+{{ open.length - MAX_OPEN }}</span>
        </p>
      </div>
    </div>

    <div v-if="notice" class="strip notice">
      <p class="title">{{ notice.title }}</p>
      <p class="detail">{{ notice.detail }}</p>
    </div>
    <div v-else class="strip">
      <ReadingValue label="Eau" :value="coolant" unit="°C" />
      <ReadingValue label="Huile" :value="oil" unit="°C" />
      <ReadingValue label="Turbo" :value="boost" unit="bar" :digits="1" />
      <ReadingValue label="Carburant" :value="litres" unit="L" :digits="1" :warn="reserve === true" />
      <ReadingValue label="Autonomie" :value="range" unit="km" :warn="reserve === true" />
      <!-- An open page hides these three: it has them too. -->
      <ReadingValue label="Moyenne" :value="average" unit="L/100 km" :digits="1" />
      <ReadingValue label="Trajet" :value="distance" unit="km" :digits="1" />
      <ReadingValue label="Batterie" :value="voltage" unit="V" :digits="1" />
    </div>
  </div>
</template>

<style scoped>
.instruments {
  position: absolute;
  inset: 0 0 calc(var(--bar-height) + var(--rev-height));
  pointer-events: none;
}
.unit {
  font-size: 26px;
}
.corner {
  position: absolute;
  top: 0;
  left: 0;
  isolation: isolate;
  width: 445px;
}
/* Keeps the figures readable: the road behind goes from black to pale grey, with white lines. Fades out before its own edges. */
.corner::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0 -160px -120px 0;
  background: radial-gradient(100% 100% at 0 0, rgb(12 13 14 / 0.8) 50%, transparent);
}
.drive {
  display: grid;
  padding: 24px 32px 18px 40px;
  grid-template-columns: 300px auto;
  column-gap: 20px;
}
.speed {
  font-size: 184px;
  line-height: 150px;
  font-weight: 500;
  text-align: right;
}
.beside {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 6px 0 8px;
}
.gear {
  font-size: 84px;
  line-height: 76px;
  font-weight: 500;
  color: var(--amber);
}
.rpm {
  margin-top: 12px;
  font-size: 40px;
  text-align: right;
}
.rpm .unit {
  margin-left: 8px;
}
.around {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 0 0 40px;
}
.alert {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 28px;
  font-weight: 500;
}
.alert-name {
  max-width: 320px;
  line-height: 1.1;
}
.others {
  color: var(--text-dim);
}
.open .others {
  margin-left: 12px;
}
.opened {
  margin-right: 12px;
  color: var(--text-dim);
}
.open {
  font-size: 25px;
}
.strip {
  position: absolute;
  inset: auto 0 0;
  display: grid;
  grid-template-columns: repeat(5, 232px) repeat(3, 1fr);
  align-items: center;
  height: 96px;
  padding: 0 0 0 40px;
  border-top: 1px solid var(--line);
  background: var(--panel);
}
.notice {
  display: flex;
  align-items: baseline;
  gap: 24px;
  line-height: 96px;
}
.title {
  font-size: 40px;
  font-weight: 500;
  color: var(--amber);
}
.detail {
  color: var(--text-dim);
}
</style>
