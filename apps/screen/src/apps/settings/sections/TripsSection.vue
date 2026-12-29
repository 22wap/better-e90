<script setup lang="ts">
import { BriefcaseBusiness, House } from 'lucide-vue-next'
import { ref } from 'vue'
import type { Place } from '../../../navigation/types'
import PlaceSearch from '../../../plan/PlaceSearch.vue'
import { usePreferences } from '../../../preferences/preferences'
import ActionRow from '../controls/ActionRow.vue'
import ChoiceList from '../controls/ChoiceList.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const addresses = [
  { key: 'home', label: 'Domicile', icon: House, placeholder: 'Adresse du domicile' },
  { key: 'work', label: 'Travail', icon: BriefcaseBusiness, placeholder: 'Adresse du travail' },
] as const
const proposals = [
  { value: 'off', label: 'Désactivé' },
  { value: 'ask', label: 'Proposer', detail: 'Pendant 20 secondes, un appui suffit pour partir' },
  { value: 'start', label: 'Démarrer tout seul', detail: 'Au bout de 20 secondes sans réponse' },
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
    <template #right>
      <SettingGroup title="Trajet du quotidien">
        <ChoiceList label="Trajet du quotidien" :options="proposals" :chosen="preferences.tripProposal" @choose="preferences.tripProposal = $event" />
        <p class="note">Près du domicile, l’écran propose d’aller au travail, et inversement.</p>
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
.search {
  position: absolute;
  inset: 0;
  background: var(--background);
}
</style>
