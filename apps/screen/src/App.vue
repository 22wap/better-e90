<script setup lang="ts">
import { provide } from 'vue'
import { recordedKeys, usePages } from './apps/data/pages'
import { createReadings, readingsKey } from './car'
import Cockpit from './Cockpit.vue'
import { createMapControl, mapControlKey } from './map/map-control'
import { createNavigation } from './navigation'
import { navigationKey } from './navigation/types'

provide(navigationKey, createNavigation())
provide(mapControlKey, createMapControl())

const pages = usePages()
// From the start, so that opening a page shows its last minutes.
provide(readingsKey, createReadings(() => recordedKeys(pages.value)))
</script>

<template>
  <Cockpit />
</template>
