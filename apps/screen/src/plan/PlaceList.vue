<script setup lang="ts">
import { Briefcase, Clock, House } from 'lucide-vue-next'
import type { Place } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import PlaceRow from './PlaceRow.vue'

const emit = defineEmits<{ pick: [place: Place]; /** Not known yet: its address is to be given. */ define: [name: 'home' | 'work'] }>()

const preferences = usePreferences()
const usual = [
  { name: 'home', label: 'Domicile', icon: House },
  { name: 'work', label: 'Travail', icon: Briefcase },
] as const

function choose(name: 'home' | 'work') {
  const place = preferences[name]
  if (place) emit('pick', place)
  else emit('define', name)
}
</script>

<!-- Where one goes most often, without typing. -->
<template>
  <div>
    <PlaceRow
      v-for="{ name, label, icon } in usual"
      :key="name"
      :icon="icon"
      :name="label"
      :detail="preferences[name]?.name ?? 'À définir'"
      @click="choose(name)"
    />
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
