<script setup lang="ts">
import { useConsumption, useEngine, useHandbrake, useOdometer, usePedals, useStability, useTrip } from '../car'
import BarGauge from '../ui/BarGauge.vue'
import FactRow from '../ui/FactRow.vue'
import { formatDuration } from '../ui/format'
import PanelGroup from '../ui/PanelGroup.vue'
import PanelSection from '../ui/PanelSection.vue'
import ReadingValue from '../ui/ReadingValue.vue'

const { accelerator, brake, brakePressure, clutch } = usePedals()
const { engaged: handbrake } = useHandbrake()
const { intervening } = useStability()
const { torque, powerCh, powerKw, load } = useEngine()
const { now, average, rate } = useConsumption()
const { distance, duration, averageSpeed } = useTrip()
const { distance: odometer } = useOdometer()
</script>

<template>
  <PanelGroup nature="Lectures">
    <PanelSection :columns="2" class="wide">
      <BarGauge label="Accélérateur" :value="accelerator" unit="%" :min="0" :max="100" />
      <BarGauge label="Freinage" :value="brakePressure" unit="bar" :min="0" :max="100" />
      <BarGauge label="Couple" :value="torque" unit="Nm" :min="-100" :max="350" />
      <BarGauge label="Puissance" :value="powerCh" unit="ch" :min="-50" :max="150" />
    </PanelSection>
    <PanelSection :columns="2" class="facts">
      <FactRow label="Embrayage" :value="clutch" />
      <FactRow label="Frein" :value="brake" />
      <FactRow label="Frein à main" :value="handbrake" />
      <FactRow label="Antidérapage" :value="intervening" />
    </PanelSection>
    <PanelSection :columns="3" class="readings">
      <ReadingValue label="Consommation" :value="now" unit="L/100 km" :digits="1" />
      <ReadingValue label="Moyenne" :value="average" unit="L/100 km" :digits="1" />
      <ReadingValue label="Débit" :value="rate" unit="L/h" :digits="1" />
      <ReadingValue label="Trajet" :value="distance" unit="km" :digits="1" />
      <ReadingValue label="Durée" :value="formatDuration(duration)" />
      <ReadingValue label="Vitesse moyenne" :value="averageSpeed" unit="km/h" />
      <ReadingValue label="Charge moteur" :value="load" unit="%" />
      <ReadingValue label="Puissance" :value="powerKw" unit="kW" />
      <ReadingValue label="Compteur" :value="odometer" unit="km" />
    </PanelSection>
  </PanelGroup>
</template>

<style scoped>
.wide {
  gap: 18px 36px;
}
.facts {
  gap: 6px 36px;
}
.readings {
  gap: 14px 24px;
}
</style>
