<script setup lang="ts">
import { computed } from 'vue'
import {
  useAirflow,
  useClimate,
  useDefrost,
  useIndicators,
  useInteriorLight,
  useLamps,
  useTemperatureSetpoints,
  type IndicatorSide,
  type SwitchableLamp,
} from '../car'
import ActionButton from '../ui/ActionButton.vue'
import PanelGroup from '../ui/PanelGroup.vue'
import PanelSection from '../ui/PanelSection.vue'
import ValueStepper from '../ui/ValueStepper.vue'

const lampNames: Record<SwitchableLamp, string> = {
  parking: 'Veilleuses',
  lowBeam: 'Croisement',
  highBeam: 'Route',
  fogFront: 'Brouillard avant',
  fogRear: 'Brouillard arrière',
}
const sideNames: Record<Exclude<IndicatorSide, 'off'>, string> = { left: 'Clignotant gauche', right: 'Clignotant droit', hazard: 'Détresse' }

const lamps = useLamps()
const { side, set: setIndicator } = useIndicators()
const { level: interior, set: setInterior } = useInteriorLight()
const { left, right, set: setTemperature } = useTemperatureSetpoints()
const { on, auto, compressor, maxCooling, residualHeat, fan, setFan, press } = useClimate()
const { windscreen, face, feet, recirculation, press: pressAirflow } = useAirflow()
const { front, rear, press: pressDefrost } = useDefrost()

const recycling = computed(() => (recirculation.value === null ? null : recirculation.value !== 'off'))
</script>

<template>
  <PanelGroup nature="Commandes">
    <PanelSection :columns="4">
      <ActionButton
        v-for="(label, lamp) in lampNames"
        :key="lamp"
        :label="label"
        :active="lamps[lamp].value"
        :action="() => lamps.set(lamp, !lamps[lamp].value)"
      />
      <ActionButton
        v-for="(label, name) in sideNames"
        :key="name"
        :label="label"
        :active="side && side === name"
        :action="() => setIndicator(side === name ? 'off' : name)"
      />
    </PanelSection>
    <PanelSection :columns="2">
      <ValueStepper label="Conducteur" :value="left" unit="°C" :digits="1" :min="16" :max="28" :step="0.5" :set="value => setTemperature('left', value)" />
      <ValueStepper label="Passager" :value="right" unit="°C" :digits="1" :min="16" :max="28" :step="0.5" :set="value => setTemperature('right', value)" />
      <ValueStepper label="Ventilation" :value="fan" :min="0" :max="7" :step="1" :set="setFan" />
      <ValueStepper label="Éclairage intérieur" :value="interior" unit="%" :min="0" :max="100" :step="20" :set="setInterior" />
    </PanelSection>
    <PanelSection :columns="4">
      <ActionButton label="Auto" :active="auto" :action="() => press('auto')" />
      <ActionButton label="Compresseur" :active="compressor" :action="() => press('compressor')" />
      <ActionButton label="Froid maximum" :active="maxCooling" :action="() => press('maxCooling')" />
      <ActionButton
        :label="recirculation === 'auto' ? 'Recyclage auto' : 'Recyclage'"
        :active="recycling"
        :action="() => pressAirflow('recirculation')"
      />
      <ActionButton label="Air parebrise" :active="windscreen" :action="() => pressAirflow('windscreen')" />
      <ActionButton label="Air visage" :active="face" :action="() => pressAirflow('face')" />
      <ActionButton label="Air pieds" :active="feet" :action="() => pressAirflow('feet')" />
      <ActionButton label="Chaleur résiduelle" :active="residualHeat" :action="() => press('residualHeat')" />
      <ActionButton label="Dégivrage avant" :active="front" :action="() => pressDefrost('defrostFront')" />
      <ActionButton label="Dégivrage arrière" :active="rear" :action="() => pressDefrost('defrostRear')" />
      <ActionButton class="off" label="Clim éteinte" :active="on === null ? null : !on" :action="() => press('off')" />
    </PanelSection>
  </PanelGroup>
</template>

<style scoped>
/* Seven rows of buttons: just what the height allows. */
section {
  gap: 6px 8px;
}
section + section {
  margin-top: 12px;
}
.off {
  grid-column: span 2;
}
</style>
