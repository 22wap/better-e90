<script setup lang="ts">
import { RotateCw } from 'lucide-vue-next'
import { onMounted } from 'vue'
import { useAssistantStatus } from '../../../assistant'
import { usePreferences } from '../../../preferences/preferences'
import SpotifySetting from '../../../spotify/SpotifySetting.vue'
import BaseButton from '../../../ui/BaseButton.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import SettingRow from '../controls/SettingRow.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const statusTexts = {
  checking: 'Vérification…',
  ready: 'Prêt',
  notConfigured: 'Pas encore configuré',
  unreachable: 'Ne répond pas',
}

const preferences = usePreferences()
const { status, detail, check } = useAssistantStatus()
onMounted(check)
</script>

<template>
  <TwoColumns>
    <template #left><SpotifySetting /></template>
    <template #right>
      <SettingGroup title="Assistant vocal">
        <SettingRow :label="statusTexts[status]" :detail>
          <BaseButton :icon="RotateCw" label="Vérifier" :disabled="status === 'checking'" @click="check" />
        </SettingRow>
        <ToggleRow
          label="Réponses à voix haute"
          detail="Sinon, seulement à l’écran"
          :on="preferences.assistantVoice"
          :set="on => void (preferences.assistantVoice = on)"
        />
        <p class="note">Il s’appelle avec le bouton Voix du volant, ou celui que vous choisissez dans Boutons.</p>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>
