<script setup lang="ts">
import { computed } from 'vue'
import NowPlaying from '../apps/media/NowPlaying.vue'
import { useCar, useFuel, useIgnition, useSpeed } from '../car'
import GuidancePanel from '../navigation/GuidancePanel.vue'
import { useStage } from '../stage/stage'
import { formatNumber } from '../ui/format'
import ReadingStrip from './ReadingStrip.vue'
import RevLine from './RevLine.vue'
import SpeedFigures from './SpeedFigures.vue'

const { mode, moving } = useStage()
const { status } = useCar()
const { awake } = useIgnition()
const { displayed: speed } = useSpeed()
const { litres, share, range, reserve } = useFuel()

/** Why the car says nothing, in one line. */
const silence = computed(() => {
  if (status.value === 'incompatible') return 'Boîtier incompatible avec cet écran'
  if (status.value === 'connecting') return 'Pas de liaison avec la voiture'
  return awake.value ? null : 'Voiture endormie'
})
const standing = computed(() => mode.value === 'showroom' && speed.value !== null && speed.value < 1)
const showsState = computed(() => silence.value !== null || standing.value)
</script>

<template>
  <div class="home" :class="[mode, { gliding: moving, silent: silence }]">
    <div class="floor">
      <div class="ground glides" />
      <ReadingStrip />
      <RevLine :width="mode === 'guide' ? 720 : 1816" />
    </div>

    <SpeedFigures class="figures" :class="{ hidden: showsState }" />
    <div class="state" :class="{ hidden: !showsState }">
      <p class="title">{{ silence ?? 'Garée' }}</p>
      <template v-if="!silence">
        <div class="tank"><div class="fuel" :class="{ reserve }" :style="{ transform: `scaleX(${share ?? 0})` }" /></div>
        <p class="left"><b :class="{ warn: reserve }">{{ formatNumber(range) }}</b> km<span class="litres">{{ formatNumber(litres, 1) }} L</span></p>
      </template>
    </div>

    <GuidancePanel class="guidance glides" :class="{ absent: mode === 'showroom' }" />
    <Transition name="music" mode="out-in">
      <div :key="mode === 'showroom' ? 'left' : 'right'" class="music glides"><NowPlaying /></div>
    </Transition>
  </div>
</template>

<style scoped>
.figures,
.state,
.floor {
  transition: opacity var(--calm);
}
.hidden,
.silent .floor {
  opacity: 0;
}

/* The dark band under the readings. Along a route it draws back to the left, so that the map goes down to the edge. */
.ground {
  position: absolute;
  inset: auto 0 0 var(--bar-width);
  height: calc(var(--strip-height) + var(--rev-height));
  border-top: 1px solid var(--line);
  background: var(--background);
  transform-origin: left;
}
.guide .ground {
  transform: scaleX(calc(720 / 1816));
}

.state {
  position: absolute;
  top: 32px;
  left: 128px;
}
.title {
  font-size: var(--type-title);
  line-height: 1.1;
  font-weight: 500;
}
.tank {
  width: 240px;
  height: 4px;
  margin: 18px 0 12px;
  background: var(--line);
}
.fuel {
  height: 100%;
  background: var(--text);
  transform-origin: left;
}
.left {
  width: 240px;
  color: var(--text-dim);
}
.left b {
  font-size: var(--type-value);
  font-weight: 500;
  color: var(--text);
}
.litres {
  float: right;
  line-height: 41px;
}
.fuel.reserve {
  background: var(--amber);
}
.left .warn {
  color: var(--amber);
}

.guidance {
  position: absolute;
  top: 24px;
  left: 0;
  transform: translateX(1336px);
}
.guide .guidance {
  transform: translateX(128px);
}

.music {
  position: absolute;
  right: 24px;
  bottom: calc(var(--strip-height) + var(--rev-height) + 16px);
}
.showroom .music {
  right: auto;
  left: 128px;
}
/* Down to the edge, just above the credit of the map. */
.guide .music {
  transform: translateY(78px);
}
.music-enter-active,
.music-leave-active {
  transition: opacity var(--calm);
}
/* Once the strip has made room. */
.gliding .music-enter-active {
  transition-delay: 0.4s;
}
.music-enter-from,
.music-leave-to {
  opacity: 0;
}
</style>
