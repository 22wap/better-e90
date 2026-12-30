<script setup lang="ts">
import { usePreferences } from '../preferences/preferences'
import { useDangers } from '.'

const { notice } = useDangers()
const preferences = usePreferences()
</script>

<!-- Seen from the corner of the eye: the edge of the whole screen, over everything. -->
<template>
  <div v-if="notice && preferences.dangerGlow" class="glow" aria-hidden="true" />
</template>

<style scoped>
.glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  box-shadow: inset 0 0 90px rgb(255 59 48 / 0.35);
}
</style>
