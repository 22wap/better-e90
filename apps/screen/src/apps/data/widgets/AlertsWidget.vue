<script setup lang="ts">
import { useAlerts } from '../../../car'
import { DASH } from '../../../ui/format'
import SeverityMark from '../../../ui/SeverityMark.vue'

const { list } = useAlerts()
</script>

<template>
  <p v-if="!list?.length" class="none">{{ list ? 'Aucune alerte' : DASH }}</p>
  <ul v-else class="lines">
    <li v-for="alert in list" :key="alert.number">
      <SeverityMark :severity="alert.severity" />
      <span class="text">{{ alert.label ?? 'Alerte inconnue' }}</span>
      <span class="code">{{ alert.number }}</span>
    </li>
  </ul>
</template>
