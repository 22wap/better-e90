<script setup lang="ts">
import { LocateFixed, Minus, Navigation2, Plus, Route } from 'lucide-vue-next'
import { computed } from 'vue'
import { useNavigation } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import BaseButton from '../ui/BaseButton.vue'
import { useMapControl } from './map-control'
import NorthIcon from './NorthIcon.vue'

const { mode } = useStage()
const { route } = useNavigation()
const preferences = usePreferences()
const { view, touches, covered, follow, overview, zoomBy, touch } = useMapControl()

/** Rolling, they only come to the hand that asks for them. */
const shown = computed(() => (mode.value === 'plan' ? !covered.value : mode.value === 'drive' && touches.value > 0))
const north = computed(() => preferences.mapOrientation === 'north')

function turn() {
  preferences.mapOrientation = north.value ? 'heading' : 'north'
  touch()
}
</script>

<template>
  <div>
    <Transition name="controls">
      <div v-if="shown" class="controls">
        <BaseButton label="Recentrer" :icon="LocateFixed" icon-only quiet :active="view === 'follow'" @click="follow" />
        <BaseButton label="Zoomer" :icon="Plus" icon-only quiet @click="zoomBy(1)" />
        <BaseButton label="Dézoomer" :icon="Minus" icon-only quiet @click="zoomBy(-1)" />
        <!-- The whole route always has the north up. -->
        <BaseButton
          :label="north ? 'Nord en haut' : 'Sens de la marche en haut'"
          :icon="north ? NorthIcon : Navigation2"
          icon-only
          quiet
          :disabled="view === 'overview'"
          @click="turn"
        />
        <BaseButton v-if="route" label="Vue d’ensemble" :icon="Route" icon-only quiet :active="view === 'overview'" @click="overview" />
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.controls {
  position: absolute;
  top: 24px;
  right: 24px;
  display: flex;
  flex-direction: column;
  border-radius: var(--radius);
  background: var(--button);
  pointer-events: auto;
}
.controls > * + * {
  border-top: 1px solid var(--background);
  border-radius: 0;
}
/* The icon alone fades: the block stays whole. */
.controls > :disabled {
  color: rgb(163 157 149 / 0.4);
  opacity: 1;
}
.controls-enter-active,
.controls-leave-active {
  /* The tap that brings them must not press the one that comes under the finger. */
  pointer-events: none;
  transition: opacity var(--calm) ease-out;
}
.controls-enter-active {
  transition-duration: 0.2s;
}
.controls-enter-from,
.controls-leave-to {
  opacity: 0;
}
</style>
