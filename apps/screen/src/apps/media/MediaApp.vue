<script setup lang="ts">
import { AudioLines, BatteryFull, BatteryLow, BatteryMedium, Bluetooth, Pause, Play, SkipBack, SkipForward } from 'lucide-vue-next'
import { computed } from 'vue'
import { useBluetooth, useMedia } from '../../device'
import { formatNumber } from '../../ui/format'
import { useAction } from '../../ui/use-action'
import CoverArt from './CoverArt.vue'
import NothingPlaying from './NothingPlaying.vue'
import SeekBar from './SeekBar.vue'
import { useCoverTint } from './cover-tint'

const { media, elapsed, playing, track, toggle, next, previous, seek } = useMedia()
const { bluetooth } = useBluetooth()
const { refusal, run } = useAction()

const tint = useCoverTint(computed(() => media.value?.cover ?? null))
const battery = computed(() => {
  const source = media.value?.source
  if (source?.kind !== 'bluetooth') return null
  return bluetooth.value?.devices.find(({ name, connected }) => connected && name === source.name)?.battery ?? null
})
const batteryIcon = computed(() => ((battery.value ?? 0) > 70 ? BatteryFull : (battery.value ?? 0) > 20 ? BatteryMedium : BatteryLow))
</script>

<template>
  <section class="media">
    <Transition name="fade">
      <div v-if="tint" :key="tint" class="tint" :style="{ background: tint }" />
    </Transition>
    <Transition name="fade">
      <div v-if="media" class="player">
        <CoverArt :src="media.cover" class="cover" />
        <div class="side">
          <p v-if="refusal" class="source refusal" role="status">{{ refusal }}</p>
          <p v-else class="source">
            <component :is="media.source.kind === 'bluetooth' ? Bluetooth : AudioLines" />
            <span class="name">{{ media.source.name }}</span>
            <span v-if="battery !== null" class="battery"><component :is="batteryIcon" />{{ formatNumber(battery) }} %</span>
          </p>
          <div class="track">
            <Transition name="words">
              <div :key="track!" class="words">
                <h1>{{ media.title }}</h1>
                <p v-if="media.artist" class="artist">{{ media.artist }}</p>
                <p v-if="media.album" class="album">{{ media.album }}</p>
              </div>
            </Transition>
          </div>
          <SeekBar v-if="media.duration !== null" :key="track!" :elapsed="elapsed" :duration="media.duration" @seek="run(seek($event))" />
          <p v-else class="live">En direct</p>
          <div class="controls">
            <button type="button" aria-label="Morceau précédent" @click="run(previous())"><SkipBack /></button>
            <button type="button" class="main" :aria-label="playing ? 'Pause' : 'Lecture'" @click="run(toggle())">
              <Pause v-if="playing" /><Play v-else />
            </button>
            <button type="button" aria-label="Morceau suivant" @click="run(next())"><SkipForward /></button>
          </div>
        </div>
      </div>
      <NothingPlaying v-else class="player" />
    </Transition>
  </section>
</template>

<style scoped>
.media {
  /* `hidden` could still be scrolled by a focus. */
  overflow: clip;
}
.tint {
  position: absolute;
  inset: 0;
}
.player {
  position: absolute;
  inset: 60px 72px 60px 60px;
  display: flex;
  gap: 72px;
  height: auto;
}
.cover {
  flex: none;
  width: 600px;
  height: 600px;
  border-radius: 8px;
}
.side {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.source {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 36px;
  font-size: 26px;
  color: var(--text-dim);
  white-space: nowrap;
}
.source svg {
  flex: none;
  width: 30px;
  height: 30px;
  stroke-width: 1.75;
}
.name {
  overflow: hidden;
  text-overflow: ellipsis;
}
.battery {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: 16px;
}
.refusal {
  color: var(--red);
}
.track {
  position: relative;
  flex: 1;
}
.words {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
h1 {
  display: -webkit-box;
  overflow: hidden;
  /* Keeps the tails of the last line. */
  padding-bottom: 8px;
  font-size: 64px;
  font-weight: 600;
  line-height: 1.12;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.artist,
.album {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.artist {
  margin-top: 6px;
  font-size: 38px;
}
.album {
  margin-top: 4px;
  font-size: 28px;
  color: var(--text-dim);
}
.live {
  height: 104px;
  padding-top: 24px;
  font-size: 28px;
  color: var(--text-dim);
}
.controls {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  height: 144px;
  margin-top: 16px;
}
.controls button {
  display: grid;
  place-items: center;
}
.controls svg {
  box-sizing: content-box;
  width: 64px;
  height: 64px;
  padding: 40px;
  border-radius: 50%;
  overflow: visible;
  fill: currentColor;
  stroke-width: 1.75;
}
.controls .main svg {
  background: rgb(255 255 255 / 10%);
}
.controls button:active svg {
  background: rgb(255 255 255 / 20%);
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
