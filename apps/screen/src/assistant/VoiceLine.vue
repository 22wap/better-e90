<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type { Phase } from './use-exchange'

const { phase, level } = defineProps<{ phase: Phase; /** 0 to 1, at this instant. */ level: () => number }>()

/** How fast the line swells, and how slowly it settles: share of the way at each frame. */
const ATTACK = 0.45
const RELEASE = 0.12

const body = useTemplateRef('body')
let shown = 0
let frame = 0

function follow() {
  const next = level()
  shown += (next - shown) * (next > shown ? ATTACK : RELEASE)
  body.value!.style.transform = `scale(${0.34 + 0.66 * shown}, ${0.14 + 0.86 * shown ** 1.5})`
  frame = requestAnimationFrame(follow)
}

// Nothing runs while nobody can be heard.
onMounted(() =>
  watch(
    () => phase === 'listening' || phase === 'speaking' || phase === 'answered' || phase === 'choosing',
    live => {
      cancelAnimationFrame(frame)
      if (live) return follow()
      shown = 0
      body.value!.style.removeProperty('transform')
    },
    { immediate: true },
  ),
)
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<!--
  The edge of the panel, and the state of the exchange. It swells with the voice, white for the driver's and amber for the car's,
  shrinks and wanders while thinking, runs from side to side once done, and breaks when something is wrong.
-->
<template>
  <div class="line" :class="phase" aria-hidden="true">
    <div class="rail left" />
    <div class="rail right" />
    <div class="wander"><div class="place"><div ref="body" class="body" /></div></div>
  </div>
</template>

<style scoped>
.line {
  position: absolute;
  inset: 0 0 auto;
  height: 2px;
  clip-path: inset(-12px 0);
}
.rail {
  position: absolute;
  top: 0;
  width: 50%;
  height: 2px;
  background: #3a3d42;
  transition: transform var(--calm) var(--ease-out);
}
.left {
  left: 0;
}
.right {
  right: 0;
}
.place {
  position: absolute;
  top: -7px;
  left: calc(50% - 600px);
  width: 1200px;
  height: 16px;
  transition:
    transform 0.5s var(--ease-out),
    opacity var(--calm) ease-out;
}
/* A lens: thick in the middle, nothing at its ends. */
.body {
  height: 100%;
  border-radius: 50%;
  background: var(--text);
  transform: scale(0.34, 0.14);
}
.speaking .body {
  background: var(--amber);
}

.thinking .place {
  transform: scale(0.42, 1.8);
}
.thinking .wander {
  animation: wander 1.5s var(--ease-glide) infinite alternate;
}
@keyframes wander {
  from {
    transform: translateX(-560px);
  }
  to {
    transform: translateX(560px);
  }
}
/* Far wider than the screen: only its straight middle shows. */
.done .place {
  transform: scale(9, 1.8);
}
.problem .place,
.writing .place {
  opacity: 0;
}
.problem .left {
  transform: translateX(-70px);
}
.problem .right {
  transform: translateX(70px);
}
</style>
