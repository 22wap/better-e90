<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import { version } from '../../../../package.json'
import { useBox } from '../../../car'
import { useDangers } from '../../../danger'
import { useDevice, useSystem } from '../../../device'
import { mapData } from '../../../map/map-data'
import FactRow from '../../../ui/FactRow.vue'
import { formatNumber } from '../../../ui/format'
import SettingGroup from '../controls/SettingGroup.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const sources = [
  { name: 'OpenStreetMap', what: 'Carte et routes, © les contributeurs', licence: 'ODbL' },
  { name: 'Protomaps', what: 'Découpage de la carte', licence: 'BSD' },
  { name: 'MapLibre', what: 'Dessin de la carte', licence: 'BSD' },
  { name: 'Valhalla, FOSSGIS', what: 'Calcul des itinéraires', licence: 'MIT' },
  { name: 'Base Adresse Nationale', what: 'Adresses à bord', licence: 'Licence ouverte 2.0' },
  { name: 'Géoplateforme, IGN', what: 'Adresses en ligne', licence: 'Licence ouverte 2.0' },
  { name: 'TinyASR', what: 'Dictée à bord', licence: 'Apache 2.0' },
  { name: 'Silero VAD', what: 'Détection de la voix', licence: 'MIT' },
  { name: 'three.js', what: 'Voiture en 3D', licence: 'MIT' },
  { name: 'Vue', what: 'Interface', licence: 'MIT' },
  { name: 'Barlow', what: 'Police, © The Barlow Project Authors', licence: 'OFL' },
  { name: 'Lucide', what: 'Icônes', licence: 'ISC' },
]

const { identity: box } = useBox()
const { identity: unit } = useDevice()
const { system } = useSystem()
const { source: dangers } = useDangers()
const credits = computed(() => (dangers.value ? [...sources, { name: dangers.value.name, what: 'Zones de danger', licence: dangers.value.licence }] : sources))

/** undefined while reading it. */
const map = shallowRef<Awaited<ReturnType<typeof mapData>>>()
onMounted(async () => (map.value = await mapData()))

const mapDate = computed(() => {
  const date = map.value?.date
  return date ? new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null
})
const mapSize = computed(() => (map.value?.bytes ? `${formatNumber(map.value.bytes / 1e6)} Mo` : null))
</script>

<template>
  <TwoColumns>
    <template #left>
      <SettingGroup title="Cet écran">
        <div class="facts">
          <FactRow label="Interface" :value="`version ${version}`" />
          <FactRow :label="box?.name ?? 'Boîtier'" :value="box && `version ${box.software}`" />
          <FactRow :label="unit?.name ?? 'Poste'" :value="unit && `version ${unit.software}`" />
          <FactRow label="Modèle" :value="system?.model ?? null" />
          <FactRow label="Android" :value="system?.android ?? null" />
          <FactRow
            label="Espace libre"
            :value="system && `${formatNumber(system.storageFree)} Go sur ${formatNumber(system.storageTotal)}`"
          />
        </div>
      </SettingGroup>
      <SettingGroup title="Carte embarquée">
        <p v-if="map === null" class="note">Aucune carte sur ce poste.</p>
        <div v-else class="facts">
          <FactRow label="Zone" :value="map?.area ?? null" />
          <FactRow label="Données du" :value="mapDate" />
          <FactRow label="Taille" :value="mapSize" />
        </div>
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup title="Crédits et licences">
        <ul>
          <li v-for="{ name, what, licence } in credits" :key="name">
            <span class="name">{{ name }}</span>
            <span class="licence">{{ licence }}</span>
            <span class="what">{{ what }}</span>
          </li>
        </ul>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>

<style scoped>
.facts {
  display: grid;
  gap: 14px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
}
ul {
  padding: 0;
  list-style: none;
}
li {
  display: grid;
  grid-template-columns: 1fr auto;
  padding: 9px 0;
  border-top: 1px solid var(--line);
}
.name {
  font-weight: 500;
}
.licence,
.what {
  font-size: var(--type-caption);
  color: var(--text-dim);
}
.what {
  grid-column: 1 / -1;
}
</style>
