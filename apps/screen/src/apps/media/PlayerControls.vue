<script setup lang="ts">
import { Pause, Play, SkipBack, SkipForward } from 'lucide-vue-next'

defineProps<{ playing: boolean; small?: boolean }>()
const emit = defineEmits<{ previous: []; toggle: []; next: [] }>()
</script>

<template>
  <div class="controls" :class="{ small }">
    <button type="button" aria-label="Morceau précédent" @click="emit('previous')"><SkipBack /></button>
    <button type="button" class="main" :aria-label="playing ? 'Pause' : 'Lecture'" @click="emit('toggle')"><Pause v-if="playing" /><Play v-else /></button>
    <button type="button" aria-label="Morceau suivant" @click="emit('next')"><SkipForward /></button>
  </div>
</template>

<style scoped>
.controls {
  --icon: 64px;
  --around: 40px;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}
.small {
  --icon: 44px;
  --around: 22px;
}
button {
  display: grid;
  place-items: center;
}
svg {
  box-sizing: content-box;
  width: var(--icon);
  height: var(--icon);
  padding: var(--around);
  border-radius: 50%;
  overflow: visible;
  fill: currentColor;
  stroke-width: 1.75;
}
.main svg {
  background: rgb(255 255 255 / 10%);
}
button:active svg {
  background: rgb(255 255 255 / 20%);
}
</style>
