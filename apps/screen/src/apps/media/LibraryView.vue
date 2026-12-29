<script setup lang="ts">
import type { CommandResult } from '@e90/protocol'
import { Check, ListPlus } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useSpotify } from '../../spotify/spotify'
import { useAction } from '../../ui/use-action'
import ListCover from './ListCover.vue'

const ADDED_MS = 3000

const { playlists, recents, playPlaylist, playItem, enqueue } = useSpotify()
const { items: lists, failed: listsFailed } = playlists
const { items: songs, failed: songsFailed } = recents
const { refusal, run } = useAction()

/** The last thing asked to play, and the last song added to the queue. */
const started = ref<string | null>(null)
const added = ref<string | null>(null)
let forgetting: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(forgetting))

onMounted(() => {
  void playlists.look()
  void recents.look()
})

async function start(uri: string, command: Promise<CommandResult>) {
  started.value = uri
  const { ok } = await run(command)
  if (!ok && started.value === uri) started.value = null
}

async function add(uri: string) {
  const { ok } = await run(enqueue(uri))
  if (!ok) return
  added.value = uri
  clearTimeout(forgetting)
  forgetting = setTimeout(() => (added.value = null), ADDED_MS)
}
</script>

<template>
  <div class="library">
    <p class="source" :class="{ refusal }" role="status">{{ refusal ?? (added ? 'Ajouté à la suite' : 'Spotify') }}</p>
    <div class="shelves">
      <div class="shelf">
        <div v-if="lists?.length" class="playlists">
          <button v-for="{ uri, name, thumbnail } in lists" :key="uri" type="button" @click="start(uri, playPlaylist(uri))">
            <ListCover :src="thumbnail" class="big" />
            <span class="name" :class="{ started: started === uri }">{{ name }}</span>
          </button>
        </div>
        <p v-else-if="lists || listsFailed" class="none">{{ lists ? 'Aucune playlist.' : 'Les playlists n’ont pas pu être lues.' }}</p>
      </div>
      <div class="shelf">
        <h2 v-if="songs?.length">Écoutés récemment</h2>
        <ul v-if="songs?.length">
          <li v-for="song in songs" :key="song.uri">
            <button type="button" class="song" @click="start(song.uri, playItem(song))">
              <ListCover :src="song.thumbnail" class="small" />
              <span class="text">
                <span class="title" :class="{ started: started === song.uri }">{{ song.title }}</span>
                <span class="artist">{{ song.artists.join(', ') }}</span>
              </span>
            </button>
            <button type="button" class="add" :aria-label="`Ajouter ${song.title} à la suite`" @click="add(song.uri)">
              <Check v-if="added === song.uri" :size="36" :stroke-width="1.75" /><ListPlus v-else :size="36" :stroke-width="1.75" />
            </button>
          </li>
        </ul>
        <p v-else-if="songsFailed" class="none">Les derniers morceaux n’ont pas pu être lus.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.library {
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
.refusal {
  color: var(--red);
}
.shelves {
  display: grid;
  flex: 1;
  grid-template-columns: 708px minmax(0, 1fr);
  gap: 56px;
  min-height: 0;
}
.shelf {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}
.playlists {
  display: grid;
  grid-template-columns: repeat(3, 220px);
  gap: 24px;
  padding-bottom: var(--space-4);
}
.playlists button {
  padding: 0;
  text-align: left;
}
.playlists button:active,
.song:active {
  opacity: 0.6;
}
.big {
  width: 220px;
  height: 220px;
}
.name {
  display: block;
  margin-top: 10px;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.name.started,
.title.started {
  color: var(--amber);
}
h2 {
  margin-bottom: 12px;
  font-size: 24px;
  font-weight: 400;
  line-height: 32px;
  color: var(--text-dim);
}
ul {
  padding: 0 0 var(--space-4);
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  height: 92px;
  border-top: 1px solid rgb(255 255 255 / 9%);
}
.song {
  display: flex;
  flex: 1;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
  height: 100%;
  padding: 0;
  text-align: left;
}
.small {
  width: 68px;
  height: 68px;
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
  font-size: 26px;
  font-weight: 500;
}
.artist {
  font-size: 22px;
  color: var(--text-dim);
}
.add {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--touch);
  height: 100%;
  color: var(--text-dim);
}
.add:active {
  color: var(--text);
}
.none {
  font-size: 26px;
  color: var(--text-dim);
}
</style>
