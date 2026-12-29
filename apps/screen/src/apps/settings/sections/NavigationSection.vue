<script setup lang="ts">
import { BriefcaseBusiness, House } from 'lucide-vue-next'
import { ref } from 'vue'
import type { Place } from '../../../navigation/types'
import { usePreferences } from '../../../preferences/preferences'
import PlaceSearch from '../../map/PlaceSearch.vue'
import ActionRow from '../controls/ActionRow.vue'
import SegmentedChoice from '../controls/SegmentedChoice.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const orientations = [
  { value: 'heading', label: 'Sens de la marche' },
  { value: 'north', label: 'Nord en haut' },
] as const
const addresses = [
  { key: 'home', label: 'Domicile', icon: House, placeholder: 'Adresse du domicile' },
  { key: 'work', label: 'Travail', icon: BriefcaseBusiness, placeholder: 'Adresse du travail' },
] as const

const preferences = usePreferences()
/** The address being looked for. */
const sought = ref<(typeof addresses)[number] | null>(null)

const describe = (place: Place | null) => (place ? [place.name, place.detail].filter(Boolean).join(', ') : 'Pas encore définie')

function pick(place: Place) {
  if (sought.value) preferences[sought.value.key] = place
  sought.value = null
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
      <SettingGroup title="Adresses">
        <ActionRow
          v-for="address in addresses"
          :key="address.key"
          :label="address.label"
          :detail="describe(preferences[address.key])"
          :icon="address.icon"
          :action="{ label: preferences[address.key] ? 'Modifier' : 'Définir', run: () => void (sought = address) }"
          :remove="preferences[address.key] ? { label: 'Effacer', run: () => void (preferences[address.key] = null) } : undefined"
        />
      </SettingGroup>
    </template>
  </TwoColumns>
  <Teleport v-if="sought" to=".settings">
    <div class="search">
      <PlaceSearch :placeholder="sought.placeholder" @pick="pick" @cancel="sought = null" />
    </div>
  </Teleport>
</template>

<style scoped>
.orientation {
  margin-bottom: var(--space-2);
}
.search {
  position: absolute;
  inset: 0;
  background: var(--background);
}
</style>
