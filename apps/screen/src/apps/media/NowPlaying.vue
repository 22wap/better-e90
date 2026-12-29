<script lang="ts">
/** Once paused for this long, the music is considered over. */
const REST_MS = 5 * 60_000

/** Outlives the component: the home puts it back elsewhere when the car moves off. */
let paused: { track: string | null; since: number } | null = null
</script>

<script setup lang="ts">
import { Pause, Play, SkipForward } from 'lucide-vue-next'
import { ref, watch } from 'vue'
import { useMedia } from '../../device'
import { useStage } from '../../stage/stage'
import CoverArt from './CoverArt.vue'
import { useCover } from './use-cover'

const { media, playing, track, toggle, next } = useMedia()
const { mode, open } = useStage()
const cover = useCover()

const resting = ref(false)
watch(
  [playing, track],
  (_, __, onCleanup) => {
    if (playing.value) paused = null
    else if (paused?.track !== track.value) paused = { track: track.value, since: performance.now() }
    const left = paused ? paused.since + REST_MS - performance.now() : Infinity
    resting.value = left <= 0
    if (!paused || resting.value) return
    const timer = setTimeout(() => (resting.value = true), left)
    onCleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)
</script>

<template>
  <Transition name="fade">
    <div v-if="media && !resting" class="now" :class="{ backed: mode !== 'showroom' }">
      <button type="button" class="open" aria-label="Ouvrir la musique" @click="open('media')">
        <CoverArt :src="cover" class="cover" />
        <span class="track">
          <Transition name="words">
            <span :key="track!" class="words">
              <span class="title">{{ media.title }}</span>
              <span class="artist">{{ media.artist ?? media.source.name }}</span>
            </span>
          </Transition>
        </span>
      </button>
      <button type="button" class="key" :aria-label="playing ? 'Pause' : 'Lecture'" @click="toggle"><Pause v-if="playing" /><Play v-else /></button>
      <button type="button" class="key" aria-label="Morceau suivant" @click="next"><SkipForward /></button>
    </div>
  </Transition>
</template>

<style scoped>
.now {
  position: relative;
  display: flex;
  width: 460px;
  height: 88px;
  pointer-events: auto;
}
/* Keeps the words readable over a bright map. Parked, there is only the floor of the scene behind. */
.backed::before {
  content: '';
  position: absolute;
  inset: 0 0 0 -8px;
  border-radius: 8px;
  background: rgb(12 13 14 / 82%);
}
.now > * {
  position: relative;
}
.open {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 16px;
  min-width: 0;
  padding: 0;
  text-align: left;
}
.cover {
  flex: none;
  width: 72px;
  height: 72px;
  border-radius: 6px;
}
.track {
  position: relative;
  flex: 1;
  height: 100%;
}
.words {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.title,
.artist {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.title {
  font-size: 26px;
  font-weight: 500;
}
.artist {
  font-size: 22px;
  color: var(--text-dim);
}
.key {
  display: grid;
  flex: none;
  place-items: center;
  width: 80px;
  border-radius: 44px;
}
.key:active,
.open:active .cover {
  background: rgb(255 255 255 / 12%);
}
.key svg {
  width: 36px;
  height: 36px;
  fill: currentColor;
  stroke-width: 1.75;
}
/* One after the other: two texts on top of each other cannot be read. */
.words-leave-active {
  transition: opacity 0.15s ease-out;
}
.words-enter-active {
  transition: opacity 0.3s ease-out 0.15s;
}
.words-enter-from,
.words-leave-to {
  opacity: 0;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.4s ease-out;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
