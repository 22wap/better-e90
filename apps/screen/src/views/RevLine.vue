<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../car'

const MAX_RPM = 5500

const { rpm } = useEngine()
const fill = computed(() => ({ transform: `scaleX(${(rpm.value ?? 0) / MAX_RPM})` }))
</script>

<template>
  <div class="revs">
    <div class="fill" :style="fill" />
    <span v-for="thousand in 5" :key="thousand" class="mark" :style="{ left: `${(thousand * 100_000) / MAX_RPM}%` }">{{ thousand }}</span>
  </div>
</template>

<style scoped>
.revs {
  position: absolute;
  inset: auto 0 var(--bar-height);
  height: var(--rev-height);
  border-top: 1px solid var(--line);
  background: var(--background);
}
.fill {
  height: 6px;
  background: var(--amber);
  transform-origin: left;
  transition: transform 0.1s linear;
}
.mark {
  position: absolute;
  top: 0;
  height: 100%;
  padding: 9px 0 0 7px;
  border-left: 2px solid var(--line);
  font-size: 20px;
  line-height: 24px;
  color: var(--text-dim);
}
</style>
