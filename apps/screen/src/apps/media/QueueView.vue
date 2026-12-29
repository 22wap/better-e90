<script setup lang="ts">
import { onMounted } from 'vue'
import { useSpotify } from '../../spotify/spotify'
import ListCover from './ListCover.vue'
import { trackTime } from './track-time'

const { queue, refresh } = useSpotify()
onMounted(refresh)
</script>

<template>
  <div class="queue">
    <p class="source">Spotify</p>
    <ol v-if="queue.length">
      <!-- The same song may come twice. -->
      <li v-for="({ uri, title, artists, thumbnail, duration }, index) in queue" :key="`${uri} ${index}`">
        <ListCover :src="thumbnail" class="cover" />
        <p class="text">
          <span class="title">{{ title }}</span>
          <span class="artist">{{ artists.join(', ') }}</span>
        </p>
        <span class="duration">{{ trackTime(duration) }}</span>
      </li>
    </ol>
    <p v-else class="none">Rien d’autre à suivre.</p>
  </div>
</template>

<style scoped>
.queue {
  display: flex;
  flex-direction: column;
}
.source {
  display: flex;
  flex: none;
  align-items: center;
  height: 80px;
  margin-bottom: 20px;
  font-size: 26px;
  color: var(--text-dim);
}
ol {
  flex: 1;
  min-height: 0;
  padding: 0 0 var(--space-4);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  height: 100px;
  border-top: 1px solid rgb(255 255 255 / 9%);
}
.cover {
  width: 76px;
  height: 76px;
}
.text {
  flex: 1;
  min-width: 0;
}
.title,
.artist {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.title {
  font-size: 30px;
  font-weight: 500;
}
.artist {
  font-size: 24px;
  color: var(--text-dim);
}
.duration {
  font-size: 24px;
  color: var(--text-dim);
}
.none {
  font-size: 28px;
  color: var(--text-dim);
}
</style>
