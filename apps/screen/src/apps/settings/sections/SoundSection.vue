<script setup lang="ts">
import { RotateCw } from 'lucide-vue-next'
import { watch } from 'vue'
import { useAssistantStatus } from '../../../assistant'
import { usePreferences } from '../../../preferences/preferences'
import BaseButton from '../../../ui/BaseButton.vue'
import SegmentedChoice from '../../../ui/SegmentedChoice.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import SettingRow from '../controls/SettingRow.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'
import SpotifySetting from './SpotifySetting.vue'

const statusTexts = {
  checking: 'Vérification…',
  ready: 'Prêt',
  onBoard: 'Prêt, à bord',
  notConfigured: 'Pas encore configuré',
  unreachable: 'Ne répond pas',
}

const engines = [
  { value: 'auto', label: 'Automatique' },
  { value: 'onboard', label: 'Toujours à bord' },
  { value: 'online', label: 'Toujours en ligne' },
] as const

const preferences = usePreferences()
const { status, detail, check } = useAssistantStatus()
watch(() => preferences.assistantEngine, check, { immediate: true })
</script>

<template>
  <TwoColumns>
    <template #left><SpotifySetting /></template>
    <template #right>
      <SettingGroup title="Assistant vocal">
        <SettingRow :label="statusTexts[status]" :detail>
          <BaseButton :icon="RotateCw" label="Vérifier" :disabled="status === 'checking'" @click="check" />
        </SettingRow>
        <SegmentedChoice v-model="preferences.assistantEngine" class="engine" label="Où l’assistant comprend" :options="engines" />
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

<style scoped>
.engine {
  margin-bottom: var(--space-2);
}
</style>
