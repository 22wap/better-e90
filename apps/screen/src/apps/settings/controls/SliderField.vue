<script setup lang="ts">
import { computed } from 'vue'

const { min = 0, max } = defineProps<{
  label: string
  shown: string
  min?: number
  max: number
  /** CSS background of the track, instead of the filled part. */ track?: string
}>()
const value = defineModel<number>({ required: true })
const share = computed(() => `${((value.value - min) / (max - min)) * 100}%`)
</script>

<template>
  <label class="slider">
    <span class="head">
      <span>{{ label }}</span><span class="shown">{{ shown }}</span>
    </span>
    <input v-model.number="value" type="range" :min="min" :max="max" :style="{ '--share': share, '--track': track }" />
  </label>
</template>

<style scoped>
.slider {
  display: block;
  padding-top: var(--space-2);
  border-top: 1px solid var(--line);
}
.head {
  display: flex;
  justify-content: space-between;
  font-weight: 500;
}
.shown {
  color: var(--text-dim);
}
input {
  display: block;
  width: 100%;
  height: var(--touch);
  margin: 0;
  appearance: none;
  background: none;
  touch-action: none;
}
input:focus-visible {
  outline: 2px solid var(--text);
}
input::-webkit-slider-runnable-track {
  height: 12px;
  border-radius: 6px;
  background: var(--track, linear-gradient(to right, var(--amber) var(--share), #3a3d42 var(--share)));
}
input::-webkit-slider-thumb {
  width: 44px;
  height: 44px;
  margin-top: -16px;
  border: 0;
  border-radius: 50%;
  appearance: none;
  background: var(--text);
}
</style>
