<script setup lang="ts">
import { RectangleEllipsis } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { usePreferences } from '../../../preferences/preferences'
import ActionRow from '../controls/ActionRow.vue'
import SettingGroup from '../controls/SettingGroup.vue'
import TypingPage from '../controls/TypingPage.vue'
import { tidyPlate } from '../plate'

const preferences = usePreferences()
/** What is being typed, null the rest of the time. */
const typed = ref<string | null>(null)
const hint = computed(() => tidyPlate(typed.value ?? '') || 'Par exemple AB-123-CD')

function submit() {
  preferences.plate = tidyPlate(typed.value ?? '')
  typed.value = null
}
</script>

<template>
  <SettingGroup title="Plaque">
    <ActionRow
      label="Immatriculation"
      :detail="preferences.plate || 'Plaque vierge'"
      :icon="RectangleEllipsis"
      :action="{ label: preferences.plate ? 'Modifier' : 'Saisir', run: () => void (typed = preferences.plate) }"
      :remove="preferences.plate ? { label: 'Effacer', run: () => void (preferences.plate = '') } : undefined"
    />
    <p class="note">Sur la voiture en 3D. Elle reste dans cet écran.</p>
    <TypingPage v-if="typed !== null" v-model="typed" title="Plaque d’immatriculation" :hint="hint" @submit="submit" @cancel="typed = null" />
  </SettingGroup>
</template>
