<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useCar, useReverse, useSpeed } from '../car'
import { useOpenings } from '../notifications/openings'
import { useStage } from '../stage/stage'
import BaseButton from '../ui/BaseButton.vue'
import { formatNumber } from '../ui/format'
import CameraPicture from './CameraPicture.vue'
import CarFromAbove from './CarFromAbove.vue'
import type { PictureState } from './supervisor'
import { useCamera } from './use-camera'
import { useObstacles } from './use-obstacles'

const { closeParking } = useStage()
const { status } = useCar()
const { displayed: speed } = useSpeed()
const { engaged: reverse } = useReverse()
const camera = useCamera()
const obstacles = useObstacles()
const { fitted, concerned, zone, figure } = obstacles
const openings = useOpenings()

const picture = ref<PictureState>('opening')
const lost = computed(() => picture.value === 'lost')
const filmed = computed(() => camera.value !== null && !lost.value)
/** Without sensors the car has nothing to tell, unless something of it is open. */
const drawn = computed(() => fitted.value || openings.value.length > 0)

/** What the driver must not count on, in one line. */
const missing = computed(() => {
  if (status.value !== 'online') return 'Pas de liaison avec la voiture'
  if (fitted.value) return camera.value && lost.value ? 'Caméra injoignable' : null
  if (filmed.value) return 'Pas de capteurs de distance'
  return camera.value ? 'Caméra injoignable, pas de capteurs de distance' : 'Ni caméra ni capteurs de distance'
})
</script>

<!-- With a camera: its picture, then the car in a column. Without: the car alone, in the middle. -->
<template>
  <section class="full" aria-label="Stationnement">
    <!-- Hidden and not removed when it is lost: it goes on trying. -->
    <CameraPicture v-if="camera" v-show="!lost" :camera="camera" @state="picture = $event" />
    <div class="around" :class="{ wide: !filmed, bare: !drawn }">
      <p class="speed">{{ formatNumber(speed) }}<span class="unit">km/h</span></p>
      <!-- In reverse it would do nothing. -->
      <BaseButton v-if="reverse === false" class="close" label="Fermer" :icon="X" icon-only @click="closeParking" />
      <CarFromAbove v-if="drawn" class="car" :obstacles="obstacles" />
      <p v-if="figure" class="figure" :class="[concerned!.end, concerned!.side, { stop: zone === 'stop' }]">
        {{ figure.value }}<span v-if="figure.unit" class="unit">{{ figure.unit }}</span>
      </p>
      <p v-if="missing" class="missing">{{ missing }}</p>
    </div>
  </section>
</template>

<style scoped>
.full {
  position: absolute;
  inset: 0 0 0 var(--bar-width);
  background: var(--background);
  pointer-events: auto;
}
.around {
  position: absolute;
  inset: 0 0 0 auto;
  width: 536px;
}
.wide {
  width: 100%;
}

.speed {
  position: absolute;
  top: 16px;
  left: var(--space-3);
  font-size: 72px;
  line-height: 1;
  font-weight: 500;
}
.unit {
  color: var(--text-dim);
  font-weight: 400;
}
.speed .unit {
  margin-left: 10px;
  font-size: var(--type-body);
}
.close {
  position: absolute;
  top: 16px;
  right: 16px;
}

/* Under the place of a notification. */
.car {
  position: absolute;
  top: 104px;
  left: 50%;
  width: 381px;
  height: 600px;
  transform: translateX(-50%);
}

/* Beside the body, at the end it is about. */
.figure {
  position: absolute;
  width: 164px;
  font-size: var(--type-figure);
  line-height: 1;
  font-weight: 600;
  text-align: center;
}
.figure .unit {
  display: block;
  font-size: var(--type-value);
}
.figure.stop {
  color: var(--red);
}
/* As wide as the column allows beside an open door. */
.around:not(.wide) .stop {
  font-size: 72px;
}
.left {
  left: 0;
}
.right {
  right: 0;
}
.front {
  top: 262px;
}
.rear {
  top: 430px;
}
.wide .figure {
  width: 340px;
  font-size: var(--type-hero);
}
.wide .figure .unit {
  font-size: var(--type-title);
}
.wide .left {
  left: calc(50% - 540px);
}
.wide .right {
  right: calc(50% - 540px);
}
.wide .front {
  top: 128px;
}
.wide .rear {
  top: 464px;
}

.missing {
  position: absolute;
  inset: auto var(--space-3) 24px;
  color: var(--text-dim);
  text-align: center;
}
/* Under the speed: at the bottom it would cross the sectors. */
.wide .missing {
  inset: 96px auto auto 26px;
}
/* Nothing of the car to draw: the speed and the reason take its place. */
.bare .speed {
  top: 210px;
  right: 0;
  left: 0;
  font-size: var(--type-hero);
  text-align: center;
}
.bare .speed .unit {
  display: block;
  margin: 0;
}
.bare .missing {
  inset: auto var(--space-3) 220px;
}
.bare.wide .missing {
  color: var(--text);
  font-size: var(--type-value);
}
</style>
