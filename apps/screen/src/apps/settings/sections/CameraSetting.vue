<script setup lang="ts">
import type { RearCamera } from '@e90/protocol'
import { ArrowLeft } from 'lucide-vue-next'
import CameraPicture from '../../../parking/CameraPicture.vue'
import { usePreferences } from '../../../preferences/preferences'
import { useStage } from '../../../stage/stage'
import BaseButton from '../../../ui/BaseButton.vue'
import SliderField from '../controls/SliderField.vue'
import ToggleRow from '../controls/ToggleRow.vue'

/** Set while looking at the picture: the lines are right when they lie along the car. */
defineProps<{ camera: RearCamera }>()
const emit = defineEmits<{ close: [] }>()

const preferences = usePreferences()
const { phase } = useStage()
</script>

<template>
  <div class="page">
    <header>
      <BaseButton :icon="ArrowLeft" label="Retour au stationnement" icon-only quiet @click="emit('close')" />
      <h2>Image et lignes de guidage</h2>
    </header>
    <div class="seen">
      <!-- The parking view covers this page: one picture at a time. -->
      <div class="frame"><CameraPicture v-if="phase === 'app'" class="picture" :camera="camera" /></div>
      <p class="note">Garez-vous droit entre deux lignes, puis réglez jusqu’à ce que celles de l’écran les suivent.</p>
    </div>
    <div class="controls">
      <ToggleRow
        label="Image retournée"
        detail="Si la gauche est à droite"
        :on="preferences.cameraFlipped"
        :set="on => void (preferences.cameraFlipped = on)"
      />
      <ToggleRow label="Lignes de guidage" :on="preferences.cameraGuides" :set="on => void (preferences.cameraGuides = on)" />
      <template v-if="preferences.cameraGuides">
        <SliderField v-model="preferences.cameraPose.height" label="Hauteur" :shown="`${preferences.cameraPose.height} cm`" :min="30" :max="150" />
        <SliderField v-model="preferences.cameraPose.tilt" label="Inclinaison" :shown="`${preferences.cameraPose.tilt}°`" :max="80" />
        <SliderField v-model="preferences.cameraPose.width" label="Largeur de vue" :shown="`${preferences.cameraPose.width}°`" :min="60" :max="170" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: grid;
  grid-template: var(--touch) 1fr / 800px 1fr;
  gap: 12px var(--space-5);
  padding-top: var(--space-3);
}
header {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  gap: var(--space-2);
}
h2 {
  font-size: 30px;
  font-weight: 500;
}
.frame {
  height: 450px;
  overflow: hidden;
  border-radius: var(--radius);
  background: var(--panel);
}
.picture {
  transform: scale(0.625);
  transform-origin: 0 0;
}
.controls > :first-child :deep(.row) {
  border-top: 0;
}
</style>
