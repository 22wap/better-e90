<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import DangerNotice from '../danger/DangerNotice.vue'
import NowPlaying from '../apps/media/NowPlaying.vue'
import { CarAtRest, useCar, useFuel, useSpeed } from '../car'
import GuidancePanel from '../navigation/GuidancePanel.vue'
import TripProposal from '../navigation/TripProposal.vue'
import { TRANSITION_MS, useStage } from '../stage/stage'
import { formatNumber } from '../ui/format'
import ReadingStrip from './ReadingStrip.vue'
import RevLine from './RevLine.vue'
import SpeedFigures from './SpeedFigures.vue'
import Telltales from './Telltales.vue'

const { phase, mode, movement, moving } = useStage()
const { status } = useCar()
const { displayed: speed } = useSpeed()
const { litres, share, range, reserve } = useFuel()

/** Why nothing comes from the car, in one line. */
const fault = computed(() => {
  if (status.value === 'incompatible') return 'Boîtier incompatible avec cet écran'
  return status.value === 'connecting' ? 'Pas de liaison avec la voiture' : null
})
const hidden = computed(() => phase.value === 'off' || phase.value === 'app')
const standing = computed(() => movement.value === 'parked' && speed.value !== null && speed.value < 1)

/** As long as the glide of `.resizing`. */
const RESIZE_MS = 500

/** The figures along the road, enlarged by a touch. They stay so until the next one: an engine warming up is watched for minutes, stops included. */
const wanted = ref(false)
const enlarged = computed(() => wanted.value && !fault.value)
const resizing = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
watch(enlarged, () => {
  resizing.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (resizing.value = false), RESIZE_MS)
})
onScopeDispose(() => clearTimeout(timer))

/** What the `.way` column holds and where it stands: it changes halfway through a glide, unseen, and never passes over the car. */
const rolling = ref(mode.value === 'drive')
watch([mode, moving], (_, __, onCleanup) => {
  const settle = () => (rolling.value = mode.value === 'drive')
  if (!moving.value) return settle()
  const halfway = setTimeout(settle, TRANSITION_MS / 2)
  onCleanup(() => clearTimeout(halfway))
})

/** On the element itself: the one that leaves must not jump to the other side. */
const musicSide = computed(() => (mode.value === 'showroom' ? 'left' : 'right'))

const FULL_WIDTH = 1816
const bandWidth = computed(() => (mode.value !== 'drive' ? FULL_WIDTH : enlarged.value ? 824 : 720))
</script>

<template>
  <div class="home" :class="[mode, { gliding: moving || resizing, resizing: resizing && !moving, enlarged }]">
    <CarAtRest :resting="hidden">
      <div class="floor" :class="{ hidden: fault && mode !== 'drive' }">
        <button
          type="button"
          class="ground glides"
          :class="{ absent: mode === 'plan' }"
          :style="{ '--share': bandWidth / FULL_WIDTH }"
          :disabled="mode !== 'drive' || fault !== null"
          :aria-label="enlarged ? 'Moins de mesures' : 'Plus de mesures'"
          :aria-expanded="enlarged"
          @click="wanted = !wanted"
        />
        <div class="instruments" :class="{ hidden: fault }">
          <ReadingStrip :enlarged="enlarged" />
          <RevLine class="glides" :class="{ absent: mode === 'plan' }" :width="bandWidth" />
        </div>
      </div>

      <div class="glides" :class="{ absent: mode === 'plan' }">
        <SpeedFigures class="figures" :class="{ hidden: fault || standing }" :enlarged="enlarged" />
        <Transition name="state" mode="out-in">
          <p v-if="fault" :key="mode === 'drive' ? 'road' : 'corner'" class="state title" :class="{ low: mode === 'drive' }">{{ fault }}</p>
          <div v-else-if="standing" class="state">
            <p class="title">Garée</p>
            <div class="tank" :class="{ unknown: share === null }"><div class="fuel" :class="{ reserve }" :style="{ transform: `scaleX(${share ?? 0})` }" /></div>
            <p class="fuelled"><b :class="{ warn: reserve }">{{ formatNumber(range) }}</b> km<span class="litres">{{ formatNumber(litres, 1) }} L</span></p>
          </div>
        </Transition>
      </div>

      <Telltales class="telltales glides" :class="{ absent: mode === 'plan' }" />
    </CarAtRest>
    <!-- One column. Rolling: guidance, then the danger ahead. At a standstill they have nothing to say: at most a trip is proposed, beside the car. -->
    <div class="way" :class="{ rolling, unseen: mode === 'plan' || rolling !== (mode === 'drive') }">
      <GuidancePanel v-if="rolling" />
      <TripProposal />
      <DangerNotice v-if="rolling" />
    </div>
    <Transition name="music" mode="out-in">
      <div :key="musicSide" class="music glides" :class="[musicSide, { absent: mode === 'plan' }]"><NowPlaying /></div>
    </Transition>
  </div>
</template>

<style scoped>
/* The figures answer the finger: the same choreography as between two modes, only shorter. */
.resizing {
  --glide: 0.5s;
  --calm: 0.18s;
  --ease-glide: cubic-bezier(0.45, 0, 0.2, 1);
}
.floor,
.instruments,
.figures {
  transition: opacity 0.35s;
}
.hidden {
  opacity: 0;
}

/* The dark band under the readings. Along the road it draws back to the left, so that the map goes down to the edge, and rises for a second row. */
.ground {
  position: absolute;
  inset: auto 0 0 var(--bar-width);
  height: calc(2 * var(--strip-height) + var(--rev-height));
  border-top: 1px solid var(--line);
  background: var(--background);
  transform: translateY(var(--strip-height)) scaleX(var(--share));
  transform-origin: left;
}
.ground:enabled {
  pointer-events: auto;
}
.ground:active {
  background: var(--panel);
}
.enlarged.drive .ground {
  transform: scaleX(var(--share));
}

.state {
  position: absolute;
  top: 32px;
  left: 128px;
}
/* On the band, where the speed was. */
.low {
  top: 643px;
}
.state-enter-active,
.state-leave-active {
  transition: opacity var(--calm);
}
.state-enter-from,
.state-leave-to {
  opacity: 0;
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
.unknown {
  visibility: hidden;
}
.fuel {
  height: 100%;
  background: var(--text);
  transform-origin: left;
}
.fuelled {
  width: 240px;
  color: var(--text-dim);
}
.fuelled b {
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
.fuelled .warn {
  color: var(--amber);
}

.telltales {
  position: absolute;
  top: 24px;
  left: 720px;
  width: 584px;
}
.way {
  position: absolute;
  top: 24px;
  left: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  width: 560px;
  transform: translateX(1336px);
}
.way.rolling {
  transform: translateX(128px);
}
.way.unseen {
  visibility: hidden;
  opacity: 0;
}
.gliding .way {
  transition:
    opacity var(--calm) ease-out,
    visibility var(--calm);
}

.music {
  position: absolute;
  bottom: calc(var(--strip-height) + var(--rev-height) + 16px);
}
.music.left {
  left: 128px;
}
.music.right {
  right: 24px;
}
/* Down to the edge, just above the credit of the map. */
.drive .music.right {
  transform: translateY(78px);
}
/* From one side to the other it does not glide: it goes, and comes back once the strip has made room. */
.music.music-enter-active,
.music.music-leave-active {
  transition: opacity var(--calm);
}
.gliding .music.music-enter-active {
  transition-delay: 0.4s;
}
.music-enter-from,
.music-leave-to {
  opacity: 0;
}
</style>
