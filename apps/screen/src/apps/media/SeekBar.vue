<script setup lang="ts">
import { computed, ref } from 'vue'
import { trackTime } from './track-time'

const props = defineProps<{ elapsed: number; duration: number }>()
const emit = defineEmits<{ seek: [seconds: number] }>()

/** Where the finger holds it. */
const held = ref<number | null>(null)
const shown = computed(() => held.value ?? props.elapsed)
const progress = computed(() => `${(props.duration ? shown.value / props.duration : 0) * 100}%`)

function secondsAt(event: PointerEvent) {
  const { left, width } = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return Math.min(1, Math.max(0, (event.clientX - left) / width)) * props.duration
}

function hold(event: PointerEvent) {
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  held.value = secondsAt(event)
}

function move(event: PointerEvent) {
  if (held.value !== null) held.value = secondsAt(event)
}

function release() {
  if (held.value === null) return
  emit('seek', held.value)
  held.value = null
}
</script>

<template>
  <div
    class="seek"
    :class="{ held: held !== null }"
    role="slider"
    aria-label="Position dans le morceau"
    aria-valuemin="0"
    :aria-valuemax="Math.floor(duration)"
    :aria-valuenow="Math.floor(shown)"
    :aria-valuetext="trackTime(shown)"
    @pointerdown="hold"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="held = null"
  >
    <div class="line">
      <div class="done" :style="{ transform: `translateX(${progress})` }" />
    </div>
    <div class="cursor" :style="{ transform: `translateX(${progress})` }"><i /></div>
    <span class="elapsed">{{ trackTime(shown) }}</span>
    <span class="remaining">−{{ trackTime(Math.floor(duration) - Math.floor(shown)) }}</span>
  </div>
</template>

<style scoped>
.seek {
  position: relative;
  height: 104px;
  touch-action: none;
}
.line {
  position: absolute;
  inset: 37px 0 auto;
  height: 6px;
  border-radius: 3px;
  background: rgb(255 255 255 / 16%);
  overflow: hidden;
}
.done {
  width: 100%;
  height: 100%;
  margin-left: -100%;
  background: var(--amber);
}
.cursor {
  position: absolute;
  inset: 40px 0 auto;
  height: 0;
}
.cursor i {
  position: absolute;
  left: -12px;
  top: -12px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--text);
  transition: transform 0.15s ease-out;
}
.held .cursor i {
  transform: scale(1.6);
}
.elapsed,
.remaining {
  position: absolute;
  bottom: 0;
  font-size: 28px;
  color: var(--text-dim);
}
.elapsed {
  left: 0;
}
.remaining {
  right: 0;
}
.held .elapsed {
  color: var(--text);
  font-weight: 600;
}
</style>
