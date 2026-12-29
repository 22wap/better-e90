<script setup lang="ts">
import { Music } from 'lucide-vue-next'
import { ref } from 'vue'

/** A small cover in a list, read only once it comes near the screen. */
defineProps<{ src: string | null }>()
const failed = ref(false)
</script>

<template>
  <span class="cover">
    <img v-if="src && !failed" :src="src" alt="" loading="lazy" decoding="async" draggable="false" @error="failed = true" />
    <Music v-else :stroke-width="1.25" aria-hidden="true" />
  </span>
</template>

<style scoped>
.cover {
  display: grid;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 6px;
  background: var(--button);
  color: #6b7078;
}
img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
svg {
  width: 40%;
  height: 40%;
}
</style>
