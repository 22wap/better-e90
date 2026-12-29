<script setup lang="ts">
import { defineAsyncComponent, provide } from 'vue'
import BootLogo from './stage/BootLogo.vue'
import { FADE } from './stage/lighting'
import { createStage, stageKey } from './stage/stage'

const stage = createStage()
provide(stageKey, stage)
const { phase, fading, prepared } = stage

const App = defineAsyncComponent(async () => {
  // Once the logo, if any, is on its way to the screen: it comes in without the main thread, that the car and the map then keep busy for seconds.
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)))
  return import('./App.vue')
})
</script>

<!-- All that the first picture needs, and nothing more: every import here delays it. -->
<template>
  <div class="light" :class="{ dark: phase === 'off', fading, still: phase === 'off' && prepared }" :style="{ '--fade': `${FADE}s` }" :inert="phase === 'off'">
    <App />
    <BootLogo />
  </div>
</template>

<style scoped>
.light {
  position: absolute;
  inset: 0;
  background: var(--background);
  transition: opacity var(--quick);
}
.fading {
  opacity: 0;
  transition: opacity var(--fade) linear;
}
.dark {
  opacity: 0;
  transition: none;
}
/* Not before all is prepared: the map needs its place on the page. */
.still {
  content-visibility: hidden;
}
</style>
