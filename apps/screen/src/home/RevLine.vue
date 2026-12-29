<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../car'

/** The width of the line, in px. */
const { width } = defineProps<{ width: number }>()

const FULL_WIDTH = 1816
const MAX_RPM = 5500

const { rpm } = useEngine()
const fill = computed(() => ({ transform: `scaleX(${(rpm.value ?? 0) / MAX_RPM})` }))
const markAt = (thousand: number) => ({ transform: `translateX(${(thousand * 1000 * width) / MAX_RPM}px)` })
</script>

<template>
  <div class="revs">
    <div class="track glides" :style="{ transform: `scaleX(${width / FULL_WIDTH})` }"><div class="fill" :style="fill" /></div>
    <span v-for="thousand in 5" :key="thousand" class="mark glides" :style="markAt(thousand)">{{ thousand }}</span>
  </div>
</template>

<style scoped>
.revs {
  position: absolute;
  inset: auto 0 0 var(--bar-width);
  height: var(--rev-height);
}
.track,
.fill {
  transform-origin: left;
}
.track {
  position: absolute;
  inset: auto 0 0;
  height: 5px;
  background: var(--line);
}
.fill {
  height: 100%;
  background: var(--amber);
  transition: transform 0.1s linear;
}
.mark {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 100%;
  padding-left: 7px;
  border-left: 2px solid var(--line);
  font-size: 20px;
  line-height: 18px;
  color: var(--text-dim);
}
</style>
