<script setup lang="ts">
import { computed } from 'vue'
import { useAlerts, useFailedBulbs, useFaultCodes, useFluids, useSeatbeltReminder, useService, useTyres } from '../car'
import FactRow from '../ui/FactRow.vue'
import { DASH } from '../ui/format'
import PanelGroup from '../ui/PanelGroup.vue'
import PanelSection from '../ui/PanelSection.vue'
import ReadingValue from '../ui/ReadingValue.vue'
import SeverityMark from '../ui/SeverityMark.vue'

const { list } = useAlerts()
const { codes } = useFaultCodes()
const { oil, brakeFront, brakeRear } = useService()
const { pressureAlert } = useTyres()
const { active: seatbelt } = useSeatbeltReminder()
const { bulbs } = useFailedBulbs()
const { coolantLow, washerLow, brakeLow, oilPressureLow } = useFluids()

const joined = (texts: readonly string[] | null) => (texts === null ? DASH : texts.join(', ') || 'Aucun')
const codesText = computed(() => joined(codes.value))
const bulbsText = computed(() => (bulbs.value?.length === 0 ? 'Aucune' : joined(bulbs.value)))
</script>

<template>
  <PanelGroup nature="Lectures" class="page">
    <div class="alerts">
      <p v-if="!list?.length" class="none">{{ list ? 'Aucune alerte' : DASH }}</p>
      <p v-for="alert in list" :key="alert.number" class="alert">
        <SeverityMark :severity="alert.severity" />
        <span class="name">{{ alert.label ?? 'Alerte inconnue' }}</span>
        <span class="number">{{ alert.number }}</span>
      </p>
    </div>
    <div class="facts">
      <PanelSection :columns="2" class="states">
        <FactRow label="Pneu dégonflé" :value="pressureAlert" :warn="pressureAlert === true" />
        <FactRow label="Ceinture à attacher" :value="seatbelt" :warn="seatbelt === true" />
        <FactRow label="Lave-glace bas" :value="washerLow" :warn="washerLow === true" />
        <FactRow label="Eau du moteur basse" :value="coolantLow" :warn="coolantLow === true" />
        <FactRow label="Liquide de frein bas" :value="brakeLow" :warn="brakeLow === true" />
        <FactRow label="Pression d’huile basse" :value="oilPressureLow" :warn="oilPressureLow === true" />
      </PanelSection>
      <PanelSection :columns="1">
        <p class="line"><span class="label">Codes défaut</span>{{ codesText }}</p>
        <p class="line"><span class="label">Ampoules grillées</span>{{ bulbsText }}</p>
      </PanelSection>
      <PanelSection :columns="3">
        <ReadingValue label="Prochaine vidange" :value="oil" unit="km" :warn="oil !== null && oil <= 0" />
        <ReadingValue label="Plaquettes avant" :value="brakeFront" unit="km" :warn="brakeFront !== null && brakeFront <= 0" />
        <ReadingValue label="Plaquettes arrière" :value="brakeRear" unit="km" :warn="brakeRear !== null && brakeRear <= 0" />
      </PanelSection>
    </div>
  </PanelGroup>
</template>

<style scoped>
.page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.alerts {
  flex: 1;
  overflow-y: auto;
  scrollbar-color: var(--text-dim) transparent;
  scrollbar-width: thin;
}
.none {
  font-size: 30px;
  color: var(--text-dim);
}
.alert {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 60px;
  border-bottom: 1px solid var(--line);
  font-size: 27px;
}
.name {
  flex: 1;
}
.number {
  padding-right: 12px;
  font-size: 22px;
  color: var(--text-dim);
}
.states {
  gap: 6px 36px;
}
.facts {
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
.line {
  display: flex;
  gap: 16px;
}
.label {
  flex: none;
  width: 200px;
  color: var(--text-dim);
}
</style>
