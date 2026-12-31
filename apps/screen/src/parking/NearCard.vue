<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed } from 'vue'
import { useStage } from '../stage/stage'
import CarFromAbove from './CarFromAbove.vue'
import { useObstacles } from './use-obstacles'

const { app, toggleParking, closeParking } = useStage()
const obstacles = useObstacles()
const { concerned, zone, figure } = obstacles

/** The end that was shown stays when nothing is near any more. Forward is where one creeps. */
const end = computed<'front' | 'rear'>(before => concerned.value?.end ?? before ?? 'front')
</script>

<!-- On the home: under the trip proposal and beside the buttons of the map, above the music. In an app: under the choice of its pages. -->
<template>
  <section class="card" :class="{ over: app }" aria-label="Obstacle proche">
    <button type="button" class="open" aria-label="Voir autour de la voiture" @click="toggleParking">
      <CarFromAbove class="car" :obstacles="obstacles" :frame="end" />
      <span v-if="figure" class="figure" :class="{ stop: zone === 'stop' }">{{ figure.value }}<span v-if="figure.unit" class="unit">{{ figure.unit }}</span></span>
    </button>
    <button type="button" class="close" aria-label="Fermer" @click="closeParking"><X :size="28" :stroke-width="1.75" aria-hidden="true" /></button>
  </section>
</template>

<style scoped>
.card {
  position: absolute;
  top: 284px;
  right: 120px;
  width: 480px;
  height: 184px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--background);
  pointer-events: auto;
}
.over {
  top: 124px;
}
.open {
  position: absolute;
  inset: 0;
  width: 100%;
  border-radius: inherit;
}
.open:active {
  background: var(--panel);
}
.car {
  position: absolute;
  top: 10px;
  left: 12px;
  width: 262px;
  height: 160px;
}
.figure {
  position: absolute;
  right: 16px;
  bottom: 20px;
  width: 180px;
  font-size: 72px;
  line-height: 1;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
}
.unit {
  margin-left: 6px;
  color: var(--text-dim);
  font-size: 28px;
  font-weight: 400;
}
.stop {
  color: var(--red);
}
.close {
  position: absolute;
  top: 0;
  right: 0;
  display: grid;
  place-items: center;
  width: var(--touch);
  height: var(--touch);
  padding: 0;
  color: var(--text-dim);
}
.close:active {
  color: var(--text);
}
</style>
