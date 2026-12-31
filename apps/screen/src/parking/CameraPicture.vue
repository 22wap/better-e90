<script setup lang="ts">
import type { RearCamera } from '@e90/protocol'
import { computed, useTemplateRef, watch } from 'vue'
import { usePreferences } from '../preferences/preferences'
import GuideLines from './GuideLines.vue'
import type { PictureState } from './supervisor'
import { usePicture } from './use-picture'

const { camera } = defineProps<{ camera: RearCamera }>()
/** Whether there is a picture to trust. It goes on trying by itself as long as it is mounted. */
const emit = defineEmits<{ state: [PictureState] }>()

const preferences = usePreferences()
const { state, aspect } = usePicture(() => camera, useTemplateRef('frame'))
watch(state, next => emit('state', next), { immediate: true })

const trusted = computed(() => state.value === 'live' || state.value === 'unchecked')
</script>

<!-- 1280 × 720, whatever the camera gives. An old picture never passes for a live one. -->
<template>
  <div class="picture" :class="state">
    <div ref="frame" class="frame" :class="{ flipped: preferences.cameraFlipped }" />
    <GuideLines v-if="trusted" :aspect="aspect" />
    <p v-if="state === 'opening'" class="message waiting">Connexion à la caméra</p>
    <p v-else-if="state === 'frozen'" class="message warning" role="alert">Image figée</p>
    <p v-else-if="state === 'lost'" class="message warning" role="alert">Caméra injoignable</p>
    <p v-else-if="state === 'unchecked'" class="note">Image non surveillée : elle peut se figer sans prévenir</p>
  </div>
</template>

<style scoped>
.picture {
  position: relative;
  width: 1280px;
  height: 720px;
  overflow: hidden;
  background: #000;
}
.frame {
  position: absolute;
  inset: 0;
}
.flipped {
  transform: scaleX(-1);
}
.frozen .frame {
  opacity: 0.3;
}
/* Put there by the source of the picture. */
.frame > :deep(*) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.message {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius);
  font-size: var(--type-title);
  font-weight: 600;
  white-space: nowrap;
}
.warning {
  background: var(--panel);
  color: var(--red);
}
/* Most cameras answer before anyone has time to wonder. */
.waiting {
  color: var(--text-dim);
  font-size: var(--type-value);
  font-weight: 500;
  animation: appear var(--calm) 0.8s ease-out backwards;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}
.note {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius);
  background: var(--panel);
  color: var(--text-dim);
  font-size: var(--type-caption);
}
</style>
