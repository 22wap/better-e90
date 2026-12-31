<script setup lang="ts">
import { ref } from 'vue'
import { usePreferences, type Preferences } from '../../../preferences/preferences'
import BaseButton from '../../../ui/BaseButton.vue'
import SegmentedChoice from '../../../ui/SegmentedChoice.vue'
import ChoiceList from '../controls/ChoiceList.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'
import DangerDataSetting from './DangerDataSetting.vue'

const orientations = [
  { value: 'heading', label: 'Sens de la marche' },
  { value: 'north', label: 'Nord en haut' },
] as const
const zones = [
  { value: 'off', label: 'Désactivées' },
  { value: 'zones', label: 'Zones de danger', detail: 'Un tronçon de route où rester attentif' },
  { value: 'exact', label: 'Position exacte des radars', detail: 'L’emplacement de chaque radar' },
] as const

const preferences = usePreferences()
/** The driver is asked once whether they take the exact positions on themselves. */
const asking = ref(false)

function choose(value: Preferences['dangerZones']) {
  if (value === 'exact' && preferences.dangerZones !== 'exact') asking.value = true
  else preferences.dangerZones = value
}
function accept() {
  preferences.dangerZones = 'exact'
  asking.value = false
}
</script>

<template>
  <TwoColumns>
    <template #left>
      <SettingGroup title="Carte">
        <SegmentedChoice v-model="preferences.mapOrientation" class="orientation" label="Orientation de la carte" :options="orientations" />
        <ToggleRow
          label="Vue inclinée"
          detail="En roulant, comme depuis le volant"
          :on="preferences.mapTilt"
          :set="on => void (preferences.mapTilt = on)"
        />
      </SettingGroup>
      <SettingGroup title="Itinéraires">
        <ToggleRow label="Éviter les péages" :on="preferences.avoidTolls" :set="on => void (preferences.avoidTolls = on)" />
        <ToggleRow label="Éviter les autoroutes" :on="preferences.avoidMotorways" :set="on => void (preferences.avoidMotorways = on)" />
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup v-if="asking" title="Position exacte des radars">
        <div class="question">
          <p>En France, afficher la position exacte des radars est interdit (Code de la route, article R413-15).</p>
          <p>Si vous l’activez, c’est sous votre seule responsabilité.</p>
          <div class="answers">
            <BaseButton label="Annuler" @click="asking = false" />
            <BaseButton label="Activer" @click="accept" />
          </div>
        </div>
      </SettingGroup>
      <SettingGroup v-else title="Alertes sur la route">
        <ChoiceList label="Alertes sur la route" :options="zones" :chosen="preferences.dangerZones" @choose="choose" />
        <ToggleRow
          v-if="preferences.dangerZones !== 'off'"
          label="Lueur au bord de l’écran"
          detail="Un battement rouge à l’approche du danger"
          :on="preferences.dangerGlow"
          :set="on => void (preferences.dangerGlow = on)"
        />
      </SettingGroup>
      <DangerDataSetting v-if="!asking && preferences.dangerZones !== 'off'" />
    </template>
  </TwoColumns>
</template>

<style scoped>
.orientation {
  margin-bottom: var(--space-2);
}
.question {
  padding-top: var(--space-3);
  border-top: 1px solid var(--line);
  line-height: 1.4;
}
.question p {
  margin-bottom: var(--space-2);
}
.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
</style>
