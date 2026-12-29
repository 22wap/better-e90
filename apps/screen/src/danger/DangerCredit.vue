<script setup lang="ts">
import { computed } from 'vue'
import { usePreferences } from '../preferences/preferences'
import { useDangers } from '.'

const { source } = useDangers()
const preferences = usePreferences()

const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const text = computed(() => {
  if (!source.value) return null
  const { name, date } = source.value
  return `${preferences.dangerZones === 'exact' ? 'Radars' : 'Zones de danger'} : ${name}, ${month.format(new Date(date))}`
})
</script>

<template>
  <span v-if="text" class="danger-credit">{{ text }}</span>
</template>

<style scoped>
.danger-credit {
  margin-left: var(--space-3);
}
</style>
