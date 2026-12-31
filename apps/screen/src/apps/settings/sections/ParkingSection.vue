<script setup lang="ts">
import { Camera, ScanEye } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { playSample } from '../../../parking/beeper'
import { useCamera } from '../../../parking/use-camera'
import { usePreferences } from '../../../preferences/preferences'
import { useStage } from '../../../stage/stage'
import BaseButton from '../../../ui/BaseButton.vue'
import { tidyCameraAddress } from '../camera-address'
import ActionRow from '../controls/ActionRow.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import SettingRow from '../controls/SettingRow.vue'
import SliderField from '../controls/SliderField.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'
import TypingPage from '../controls/TypingPage.vue'
import CameraSetting from './CameraSetting.vue'

const preferences = usePreferences()
const { parking, toggleParking } = useStage()
const camera = useCamera()

const adjusting = ref(false)
/** The stage refused: only it knows how fast is too fast. */
const refused = ref(false)

function show() {
  toggleParking()
  refused.value = parking.value !== 'full'
}

const cameraDetail = computed(() => {
  if (preferences.cameraAddress) return preferences.cameraAddress
  if (!camera.value) return 'Aucune'
  return camera.value.kind === 'input' ? camera.value.name : 'Celle du poste'
})

/** The address being typed, null the rest of the time. */
const typed = ref<string | null>(null)
/** The one that was refused, until it is changed. */
const wrong = ref<string | null>(null)

function submit() {
  const address = tidyCameraAddress(typed.value ?? '')
  if (address === null) {
    wrong.value = typed.value
    return
  }
  preferences.cameraAddress = address
  typed.value = null
}
</script>

<template>
  <CameraSetting v-if="adjusting && camera" :camera="camera" @close="adjusting = false" />
  <TwoColumns v-else>
    <template #left>
      <SettingGroup title="Capteurs">
        <SettingRow label="Vue de stationnement" :detail="refused ? 'À moins de 10 km/h seulement' : 'S’ouvre seule en marche arrière'" :refused="refused">
          <BaseButton label="Voir" @click="show" />
        </SettingRow>
        <ToggleRow
          label="Aussi en avançant"
          detail="À basse vitesse, quand un obstacle est proche"
          :on="preferences.parkingAhead"
          :set="on => void (preferences.parkingAhead = on)"
        />
        <ToggleRow label="Bips" :on="preferences.parkingBeeps" :set="on => void (preferences.parkingBeeps = on)" />
        <!-- `change` comes once, when the finger leaves. -->
        <SliderField
          v-if="preferences.parkingBeeps"
          v-model="preferences.parkingVolume"
          label="Volume des bips"
          :shown="`${preferences.parkingVolume} %`"
          :min="10"
          :max="100"
          @change="playSample(preferences.parkingVolume)"
        />
        <p class="note">Si la voiture bipe déjà toute seule, coupez les bips de l’écran.</p>
      </SettingGroup>
    </template>
    <template #right>
      <SettingGroup title="Caméra de recul">
        <ActionRow
          label="Caméra"
          :detail="cameraDetail"
          :icon="Camera"
          :action="{ label: preferences.cameraAddress ? 'Modifier' : 'Adresse Wi-Fi', run: () => void (typed = preferences.cameraAddress) }"
          :remove="preferences.cameraAddress ? { label: 'Oublier', run: () => void (preferences.cameraAddress = '') } : undefined"
        />
        <SettingRow label="Image et lignes de guidage" :detail="camera ? 'Sens, hauteur, inclinaison, largeur' : 'Il faut d’abord une caméra'" :icon="ScanEye">
          <BaseButton label="Régler" :disabled="!camera" @click="adjusting = true" />
        </SettingRow>
        <p class="note">Une caméra câblée sur le poste s’affiche toute seule. Elle ne se règle pas ici.</p>
      </SettingGroup>
      <TypingPage
        v-if="typed !== null"
        v-model="typed"
        title="Adresse de la caméra"
        :hint="wrong === typed ? 'Il faut une adresse http' : 'Par exemple 192.168.1.50/video, ou vide pour celle du poste'"
        :wrong="wrong === typed"
        @submit="submit"
        @cancel="typed = null"
      />
    </template>
  </TwoColumns>
</template>
