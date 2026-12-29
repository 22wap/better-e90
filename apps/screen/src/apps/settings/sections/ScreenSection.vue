<script setup lang="ts">
import { Play, Power } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useDisplay } from '../../../device'
import { usePreferences } from '../../../preferences/preferences'
import { useStage } from '../../../stage/stage'
import BaseButton from '../../../ui/BaseButton.vue'
import { useAction } from '../../../ui/use-action'
import SettingGroup from '../controls/SettingGroup.vue'
import SettingRow from '../controls/SettingRow.vue'
import SliderField from '../controls/SliderField.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'

/** Never dark enough to lose the slider itself. */
const DIMMEST = 5

const { brightness, setBrightness, turn } = useDisplay()
const { refusal, run } = useAction()
const preferences = usePreferences()
const { replayBoot } = useStage()

const wanted = ref<number | null>(null)
let sending = false

/** A finger gives more values than the display can take: only the latest one waits. */
async function dim(value: number) {
  wanted.value = value
  if (sending) return
  sending = true
  let sent: number
  do {
    sent = wanted.value
    await run(setBrightness(sent))
  } while (wanted.value !== sent)
  sending = false
  wanted.value = null
}

const shown = computed(() => wanted.value ?? brightness.value)
</script>

<template>
  <TwoColumns>
    <template #left>
      <SettingGroup title="Affichage">
        <SliderField
          v-if="shown !== null"
          label="Luminosité"
          :shown="`${Math.round(shown)} %`"
          :min="DIMMEST"
          :max="100"
          :model-value="shown"
          @update:model-value="dim"
        />
        <SettingRow v-else label="Luminosité" detail="Pas disponible sur ce poste" />
        <SettingRow label="Éteindre l’écran" :detail="refusal ?? 'Un appui sur le bouton du poste le rallume'" :refused="refusal !== null">
          <BaseButton :icon="Power" label="Éteindre" @click="run(turn(false))" />
        </SettingRow>
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup title="Accueil">
        <ToggleRow
          label="Passage automatique à la carte"
          detail="La voiture à l’arrêt, la carte en roulant"
          :on="preferences.automaticStage"
          :set="on => void (preferences.automaticStage = on)"
        />
        <ToggleRow
          label="Animation de démarrage"
          detail="À chaque allumage de l’écran"
          :on="preferences.startAnimation"
          :set="on => void (preferences.startAnimation = on)"
        />
        <SettingRow label="Aperçu de l’animation">
          <BaseButton :icon="Play" label="Revoir" @click="replayBoot" />
        </SettingRow>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>
