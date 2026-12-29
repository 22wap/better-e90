<script setup lang="ts">
import { Clock, LocateFixed, Search } from 'lucide-vue-next'
import { computed, ref, shallowRef, watch } from 'vue'
import { usePosition } from '../device'
import { useNavigation, type Place } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import PlaceRow from './PlaceRow.vue'
import { usualPlaces } from './usual-places'

type Usual = (typeof usualPlaces)[number]['name']

const emit = defineEmits<{ pick: [place: Place]; /** Not known yet: its address is to be looked for. */ define: [name: Usual] }>()

const { describe } = useNavigation()
const { position } = usePosition()
const preferences = usePreferences()

/** The one whose two ways to be defined are shown. */
const opened = ref<Usual | null>(null)
/** Where the car is, once named. */
const here = shallowRef<Place | null>(null)
const located = computed(() => position.value !== null)

watch([opened, located], async (_, __, onCleanup) => {
  here.value = null
  if (!opened.value || !position.value) return
  const request = new AbortController()
  onCleanup(() => request.abort())
  const { longitude, latitude } = position.value
  const found = await describe([longitude, latitude], request.signal).catch(() => null)
  if (!request.signal.aborted) here.value = found
})

function choose(name: Usual) {
  const place = preferences[name]
  if (place) emit('pick', place)
  else opened.value = opened.value === name ? null : name
}

function keepHere(name: Usual) {
  preferences[name] = here.value
  opened.value = null
}
</script>

<!-- Where one goes most often, without typing. -->
<template>
  <div>
    <template v-for="{ name, label, icon } in usualPlaces" :key="name">
      <PlaceRow
        :icon="icon"
        :name="label"
        :detail="preferences[name]?.name ?? (opened === name ? 'Pour proposer le trajet au départ' : 'À définir')"
        :aria-expanded="preferences[name] ? undefined : opened === name"
        @click="choose(name)"
      />
      <template v-if="opened === name">
        <PlaceRow
          class="way"
          :icon="LocateFixed"
          name="Enregistrer ma position"
          :detail="here?.name ?? (located ? 'Recherche de l’adresse' : 'Position inconnue')"
          :disabled="!here"
          @click="keepHere(name)"
        />
        <PlaceRow class="way" :icon="Search" name="Chercher une adresse" @click="emit('define', name)" />
      </template>
    </template>
    <PlaceRow
      v-for="place in preferences.recentPlaces"
      :key="`${place.longitude} ${place.latitude}`"
      :icon="Clock"
      :name="place.name"
      :detail="place.detail"
      @click="emit('pick', place)"
    />
  </div>
</template>

<style scoped>
.way {
  padding-left: 58px;
}
</style>
