<script setup lang="ts">
import { computed, provide } from 'vue'
import { apps } from './apps'
import PairingRequest from './apps/settings/PairingRequest.vue'
import AssistantLayer from './assistant/AssistantLayer.vue'
import { createDangers, dangersKey } from './danger'
import HomeView from './home/HomeView.vue'
import SideBar from './home/SideBar.vue'
import MapView from './map/MapView.vue'
import MapControls from './map/MapControls.vue'
import NotificationStack from './notifications/NotificationStack.vue'
import PlanView from './plan/PlanView.vue'
import CarView from './scene/CarView.vue'
import BootLogo from './stage/BootLogo.vue'
import MapVeil from './stage/MapVeil.vue'
import { createStage, stageKey } from './stage/stage'

const stage = createStage()
provide(stageKey, stage)
provide(dangersKey, createDangers(stage))

const { phase, mode, app: opened, revealed, skip } = stage
const app = computed(() => apps.find(({ name }) => name === opened.value) ?? null)
</script>

<!-- From back to front. The map and the car stay alive under the apps, and rest while hidden. A touch ends the current transition. -->
<template>
  <div v-show="phase !== 'off'" class="cockpit" :class="{ revealed }" @pointerdown.capture="skip">
    <MapView v-show="!app" class="layer" />
    <div v-show="!app" class="layer passive">
      <MapVeil class="layer" />
      <CarView class="layer" />
      <HomeView class="layer figures" />
      <Transition name="panel"><PlanView v-if="mode === 'plan'" class="app passive" /></Transition>
      <MapControls class="layer passive" />
    </div>
    <Transition name="app">
      <component :is="app.view" v-if="app" :key="app.name" class="app solid" />
    </Transition>
    <SideBar class="bar figures" />
    <NotificationStack class="layer passive" />
    <AssistantLayer class="layer passive" />
    <PairingRequest class="layer passive" />
    <BootLogo class="layer passive" />
  </div>
</template>

<style scoped>
.cockpit,
.layer {
  position: absolute;
  inset: 0;
}
/* Lets the finger reach the map below; what can be touched on top says so itself with `pointer-events: auto`. */
.passive {
  pointer-events: none;
}
.bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--bar-width);
}
.app {
  position: absolute;
  inset: 0 0 0 var(--bar-width);
}
.solid {
  background: var(--background);
}
.figures {
  opacity: 0;
  transition: opacity 0.7s ease-out;
}
.revealed .figures {
  opacity: 1;
}
.app-enter-active,
.app-leave-active,
.panel-enter-active,
.panel-leave-active {
  transition:
    opacity 0.25s ease-out,
    transform 0.25s ease-out;
}
.app-enter-from,
.app-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
/* It stands on the left: it comes from there. */
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateX(-24px);
}
</style>
