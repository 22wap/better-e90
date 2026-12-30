<script setup lang="ts">
import { useStage } from '../stage/stage'
import CameraPicture from './CameraPicture.vue'
import { useBeeps } from './use-beeps'
import { useCamera } from './use-camera'

const { parking } = useStage()
const camera = useCamera()
useBeeps()
</script>

<!-- What is around the car: the whole screen in reverse, a card when something is near at low speed. -->
<template>
  <div>
    <section v-if="parking === 'full'" class="full" aria-label="Stationnement">
      <CameraPicture v-if="camera" :camera="camera" />
    </section>
  </div>
</template>

<style scoped>
.full {
  position: absolute;
  inset: 0 0 0 var(--bar-width);
  background: var(--background);
  pointer-events: auto;
}
</style>
