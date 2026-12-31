<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { usePreferences } from '../preferences/preferences'
import { useDangers } from '.'

/** How much faster the heart beats above the limit. */
const HURRIED = 1.25

const { alert } = useDangers()
const { over, pressing } = alert
const preferences = usePreferences()
const edge = useTemplateRef('edge')

/** Unlike another duration, another rate goes on from where the beat is. */
const pace = () => edge.value?.getAnimations().forEach(beat => beat.updatePlaybackRate(over.value ? HURRIED : 1))
watch(over, pace)
</script>

<!-- Seen from the corner of the eye: the edge of the whole screen, over everything. -->
<template>
  <Transition name="glow">
    <div v-show="pressing && preferences.dangerGlow" class="glow" :class="{ over }" aria-hidden="true">
      <div ref="edge" class="edge" @animationstart="pace" />
    </div>
  </Transition>
</template>

<style scoped>
.glow,
.edge {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.glow {
  opacity: 0.7;
  transition: opacity 0.8s ease-out;
}
.over {
  opacity: 0.9;
}
.glow-enter-from,
.glow-leave-to {
  opacity: 0;
}
/* Painted once, on a layer of its own: only its opacity ever changes. It has faded where the figures stand. */
.edge {
  --fade: rgb(214 28 18 / 0.62), rgb(214 28 18 / 0.36) 12px, rgb(214 28 18 / 0.17) 30px, rgb(214 28 18 / 0.06) 60px, rgb(214 28 18 / 0) 100px;
  background:
    linear-gradient(to right, var(--fade)),
    linear-gradient(to left, var(--fade)),
    linear-gradient(to bottom, var(--fade)),
    linear-gradient(to top, var(--fade));
  animation: heartbeat 1.5s ease-in-out infinite;
  will-change: opacity;
}
/* Two close beats, then a rest that is never dark. */
@keyframes heartbeat {
  0%,
  62%,
  100% {
    opacity: 0.45;
  }
  12% {
    opacity: 1;
  }
  24% {
    opacity: 0.62;
  }
  36% {
    opacity: 0.88;
  }
}
</style>
