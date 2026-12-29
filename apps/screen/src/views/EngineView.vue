<script setup lang="ts">
import { computed } from 'vue'
import {
  useAirIntake,
  useBattery,
  useCoolant,
  useExhaust,
  useOil,
  useParticleFilter,
  useRail,
  useStopStart,
  useTurbo,
  useWarmUp,
  type WarmUp,
} from '../car'
import ActionButton from '../ui/ActionButton.vue'
import BarGauge from '../ui/BarGauge.vue'
import { DASH } from '../ui/format'
import PanelGroup from '../ui/PanelGroup.vue'
import PanelSection from '../ui/PanelSection.vue'
import ReadingValue from '../ui/ReadingValue.vue'

const warmUpNames: Record<WarmUp, string> = { cold: 'Froid', warming: 'En chauffe', ready: 'Prêt' }

const { temperature: coolant } = useCoolant()
const { temperature: oil, level: oilLevel } = useOil()
const { state: warmUp } = useWarmUp()
const { temperature: chargeAir } = useAirIntake()
const { beforeFilter } = useExhaust()
const { boost, boostTarget } = useTurbo()
const { pressure: rail, target: railTarget } = useRail()
const { soot, distance, interval, state: filterState } = useParticleFilter()
const { voltage } = useBattery()
const stopStart = useStopStart()
const { enabled: stopStartEnabled, active: stopStartActive } = stopStart

const filterText = computed(() =>
  filterState.value === null ? DASH : { idle: 'Au repos', requested: 'Demandée', active: 'En cours', interrupted: 'Arrêtée' }[filterState.value],
)
</script>

<template>
  <PanelGroup nature="Commandes">
    <PanelSection :columns="2">
      <ActionButton label="Stop-start autorisé" :active="stopStartEnabled" :action="() => stopStart.set(!stopStartEnabled)" />
    </PanelSection>
  </PanelGroup>
  <PanelGroup nature="Lectures">
    <PanelSection :columns="4" class="readings">
      <ReadingValue label="Eau" :value="coolant" unit="°C" />
      <ReadingValue label="Huile" :value="oil" unit="°C" />
      <ReadingValue label="Niveau d’huile" :value="oilLevel" unit="mm" />
      <ReadingValue label="Moteur" :value="warmUp && warmUpNames[warmUp]" />
      <ReadingValue label="Air du turbo" :value="chargeAir" unit="°C" />
      <ReadingValue label="Échappement" :value="beforeFilter" unit="°C" />
      <ReadingValue label="Batterie" :value="voltage" unit="V" :digits="1" />
      <ReadingValue label="Coupé à l’arrêt" :value="stopStartActive === null ? null : stopStartActive ? 'Oui' : 'Non'" />
    </PanelSection>
    <PanelSection :columns="1" class="gauges">
      <BarGauge label="Turbo" :value="boost" unit="bar" :digits="2" :min="-0.2" :max="1.8" :target="boostTarget" />
      <BarGauge label="Rampe d’injection" :value="rail" unit="bar" :min="0" :max="1800" :target="railTarget" />
    </PanelSection>
    <PanelSection :columns="4">
      <ReadingValue label="Suie du filtre" :value="soot" unit="g" :digits="1" />
      <ReadingValue label="Régénération" :value="filterText" :warn="filterState === 'active'" />
      <ReadingValue label="Dernière il y a" :value="distance" unit="km" />
      <ReadingValue label="D’habitude tous les" :value="interval" unit="km" />
    </PanelSection>
  </PanelGroup>
</template>

<style scoped>
.readings {
  gap: 8px;
}
.gauges {
  gap: 6px;
}
</style>
