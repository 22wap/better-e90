<script setup lang="ts">
import { ref } from 'vue'
import { useConsoleButtons } from './car'
import CarView from './scene/CarView.vue'
import SidePanel from './ui/SidePanel.vue'
import AlertsView from './views/AlertsView.vue'
import ComfortView from './views/ComfortView.vue'
import DriveView from './views/DriveView.vue'
import EngineView from './views/EngineView.vue'
import InstrumentsView from './views/InstrumentsView.vue'
import OpeningsView from './views/OpeningsView.vue'
import RevLine from './views/RevLine.vue'
import StatusView from './views/StatusView.vue'

const CONSOLE_PAGES = 4
const pages = [
  { name: 'Conduite', view: DriveView },
  { name: 'Moteur', view: EngineView },
  { name: 'Ouvrants', view: OpeningsView },
  { name: 'Lumières et clim', view: ComfortView },
  { name: 'Alertes', view: AlertsView },
]
/** Index in `pages`, null when only the car shows. */
const page = ref<number | null>(null)

const toggle = (index: number) => (page.value = page.value === index ? null : index)

useConsoleButtons(event => {
  if (event.type === 'press' && event.button <= CONSOLE_PAGES) toggle(event.button - 1)
})
</script>

<template>
  <div class="cockpit">
    <CarView class="scene" />
    <InstrumentsView />
    <Transition name="slide">
      <SidePanel v-if="page !== null" :title="pages[page]!.name" @close="page = null">
        <component :is="pages[page]!.view" />
      </SidePanel>
    </Transition>
    <RevLine />
    <nav>
      <button v-for="({ name }, index) in pages" :key="name" type="button" :aria-pressed="page === index" @click="toggle(index)">{{ name }}</button>
      <StatusView class="status" />
    </nav>
  </div>
</template>

<style scoped>
.cockpit {
  height: 100%;
}
/* The car stands above the readings and left of where a page opens. What this leaves uncovered on the right is black in the scene too. */
.scene {
  position: absolute;
  top: -90px;
  left: -140px;
}
.slide-enter-active,
.slide-leave-active {
  transition: transform 0.2s ease-out;
}
.slide-enter-from,
.slide-leave-to {
  transform: translateX(100%);
}
nav {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  height: var(--bar-height);
  border-top: 1px solid var(--line);
  background: var(--background);
}
nav button {
  flex: 1;
  border-top: 4px solid transparent;
  font-size: 28px;
  color: var(--text-dim);
  border-right: 1px solid var(--line);
}
.status {
  width: 440px;
  padding-right: 40px;
}
nav button[aria-pressed='true'] {
  border-top-color: var(--amber);
  color: var(--text);
}
</style>
