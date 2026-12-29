<script setup lang="ts">
import { shallowRef, watch } from 'vue'

const { text } = defineProps<{ text: string }>()

const STAGGER_MS = 34
const LONGEST_WAIT_MS = 400

/** A capital or a comma that comes late does not make another word. */
const same = (a: string, b: string) => a.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() === b.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

type Word = { key: string; word: string; delay: string }
const words = shallowRef<readonly Word[]>([])

/** Only what is new rises, one word after the other: those already there keep still. */
watch(
  () => text,
  next => {
    const before = words.value
    let fresh = 0
    words.value = next.split(/\s+/).filter(Boolean).map((word, i) => {
      const known = before[i]
      if (known && same(known.word, word)) return { ...known, word }
      return { key: `${i} ${word}`, word, delay: `${Math.min(LONGEST_WAIT_MS, STAGGER_MS * fresh++)}ms` }
    })
  },
  { immediate: true },
)
</script>

<template>
  <p :aria-label="text">
    <template v-for="{ key, word, delay } in words" :key="key"><span class="word" :style="{ animationDelay: delay }">{{ word }}</span>{{ ' ' }}</template>
  </p>
</template>

<style scoped>
.word {
  display: inline-block;
  animation: rise 0.42s var(--ease-out) backwards;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(0.45em);
  }
}
</style>
