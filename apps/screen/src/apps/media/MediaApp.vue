<script setup lang="ts">
import { AudioLines, BatteryFull, BatteryLow, BatteryMedium, Bluetooth } from 'lucide-vue-next'
import { computed, watch } from 'vue'
import { useBluetooth, useElapsed, useMedia } from '../../device'
import { useSpotify } from '../../spotify/spotify'
import { useStage } from '../../stage/stage'
import { formatNumber } from '../../ui/format'
import SegmentedChoice from '../../ui/SegmentedChoice.vue'
import { useAction } from '../../ui/use-action'
import CoverArt from './CoverArt.vue'
import LibraryView from './LibraryView.vue'
import NothingPlaying from './NothingPlaying.vue'
import PlayerControls from './PlayerControls.vue'
import QueueView from './QueueView.vue'
import SeekBar from './SeekBar.vue'
import { useCoverTint } from './cover-tint'
import { useCover } from './use-cover'
import { mediaViews, type MediaView } from './views'

const pages = mediaViews.map(({ view, label }) => ({ value: view, label }))

const { media, playing, track, toggle, next, previous, seek } = useMedia()
const elapsed = useElapsed()
const { bluetooth } = useBluetooth()
const { active: spotify } = useSpotify()
const { views, open } = useStage()
const { refusal, run } = useAction()

const page = computed<MediaView>({
  get: () => (spotify.value && pages.find(({ value }) => value === views.media)?.value) || 'player',
  set: view => open('media', view),
})
// A page that left does not come back by itself under the finger.
watch([spotify, () => views.media], () => void (!spotify.value && page.value !== (views.media ?? 'player') && open('media', 'player')), {
  immediate: true,
})

const cover = useCover()
const tint = useCoverTint(cover)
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
      <div v-if="media" class="player" :class="{ aside: page !== 'player' }">
        <CoverArt :src="cover" class="cover" />
        <Transition name="page">
          <div v-if="page === 'player'" class="side">
            <p v-if="refusal" class="source refusal" role="status">{{ refusal }}</p>
            <p v-else class="source" :class="{ short: spotify }">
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
            <PlayerControls :playing="playing" class="wide" @previous="run(previous())" @toggle="run(toggle())" @next="run(next())" />
          </div>
          <div v-else class="reduced">
            <div class="track">
              <Transition name="words">
                <div :key="track!" class="words">
                  <h1>{{ media.title }}</h1>
                  <p v-if="refusal" class="artist refusal" role="status">{{ refusal }}</p>
                  <p v-else-if="media.artist" class="artist">{{ media.artist }}</p>
                </div>
              </Transition>
            </div>
            <PlayerControls :playing="playing" small @previous="run(previous())" @toggle="run(toggle())" @next="run(next())" />
          </div>
        </Transition>
        <Transition name="page">
          <QueueView v-if="page === 'queue'" class="page" />
          <LibraryView v-else-if="page === 'library'" class="page" />
        </Transition>
        <Transition name="fade">
          <SegmentedChoice v-if="spotify" v-model="page" class="pages" label="Page de la musique" :options="pages" />
        </Transition>
      </div>
      <NothingPlaying v-else class="nothing" />
    </Transition>
  </section>
</template>

<style scoped>
.media {
  /* `hidden` could still be scrolled by a focus. */
  overflow: clip;
}
.tint,
.player {
  position: absolute;
  inset: 0;
}
.nothing {
  position: absolute;
  inset: 60px 72px 60px 60px;
  height: auto;
}
.cover {
  position: absolute;
  left: 60px;
  top: 60px;
  width: 600px;
  height: 600px;
  border-radius: 8px;
  transform-origin: 0 0;
  transition: transform var(--calm) var(--ease-out);
}
.aside .cover {
  transform: scale(0.64);
}
.side {
  position: absolute;
  inset: 60px 72px 60px 732px;
  display: flex;
  flex-direction: column;
}
.reduced {
  position: absolute;
  inset: 460px auto 40px 60px;
  display: flex;
  flex-direction: column;
  width: 384px;
}
.page {
  position: absolute;
  inset: 38px 72px 0 508px;
}
.pages {
  position: absolute;
  right: 72px;
  top: 38px;
  width: 560px;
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
/* Leaves the room of the pages. */
.short {
  width: 420px;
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
.reduced .words {
  justify-content: flex-start;
}
.reduced h1 {
  padding-bottom: 4px;
  font-size: 32px;
}
.reduced .artist {
  margin-top: 0;
  font-size: 26px;
}
.reduced .artist:not(.refusal) {
  color: var(--text-dim);
}
.live {
  height: 104px;
  padding-top: 24px;
  font-size: 28px;
  color: var(--text-dim);
}
.wide {
  height: 144px;
  margin-top: 16px;
}
/* One after the other: two texts on top of each other cannot be read. */
.words-leave-active,
.page-leave-active {
  transition: opacity 0.15s ease-out;
}
.words-enter-active,
.page-enter-active {
  transition: opacity 0.3s ease-out 0.15s;
}
.words-enter-from,
.words-leave-to,
.page-enter-from,
.page-leave-to {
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
