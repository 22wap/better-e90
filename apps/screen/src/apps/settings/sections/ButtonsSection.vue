<script setup lang="ts">
import { ArrowLeft, RotateCcw, Undo2 } from 'lucide-vue-next'
import { computed, ref, shallowRef } from 'vue'
import { useButtonCapture } from '../../../actions/use-buttons'
import { defaultPreferences, usePreferences, type ButtonAction, type ButtonName } from '../../../preferences/preferences'
import BaseButton from '../../../ui/BaseButton.vue'
import ActionChoice from '../buttons/ActionChoice.vue'
import { sameAction, useButtonActions } from '../buttons/button-actions'
import ConsoleDrawing from '../buttons/ConsoleDrawing.vue'
import WheelDrawing from '../buttons/WheelDrawing.vue'

const names: Record<ButtonName, string> = {
  wheelVoice: 'Voix',
  wheelPhone: 'Téléphone',
  wheelNext: 'Suivant',
  wheelPrevious: 'Précédent',
  console1: 'Bouton 1',
  console2: 'Bouton 2',
  console3: 'Bouton 3',
  console4: 'Bouton 4',
  console6: 'Bouton 6',
}

const preferences = usePreferences()
const { families, describe } = useButtonActions()

/** The button whose action is being chosen. */
const chosen = ref<ButtonName | null>(null)
useButtonCapture(button => (chosen.value = button))

/** What the buttons did before going back to the first choices: one more touch brings it back. */
const replaced = shallowRef<Record<ButtonName, ButtonAction> | null>(null)
const defaults = defaultPreferences().buttons
const changed = computed(() => (Object.keys(defaults) as ButtonName[]).some(name => !sameAction(defaults[name], preferences.buttons[name])))

function assign(action: ButtonAction) {
  preferences.buttons[chosen.value!] = action
  replaced.value = null
  chosen.value = null
}
function restore() {
  replaced.value = preferences.buttons
  preferences.buttons = { ...defaults }
}
function undo() {
  preferences.buttons = replaced.value!
  replaced.value = null
}
</script>

<template>
  <div class="buttons">
    <template v-if="chosen">
      <header>
        <BaseButton class="back" :icon="ArrowLeft" label="Tous les boutons" icon-only quiet @click="chosen = null" />
        <h2>{{ names[chosen] }}</h2>
        <p>{{ chosen.startsWith('wheel') ? 'Volant' : 'Console' }}</p>
      </header>
      <ActionChoice :key="chosen" class="choice" :families :current="preferences.buttons[chosen]" @choose="assign" />
    </template>
    <template v-else>
      <header>
        <h2>Volant et console</h2>
        <p>Touchez un bouton, ici ou dans la voiture</p>
        <BaseButton v-if="replaced" class="aside" :icon="Undo2" label="Annuler" quiet @click="undo" />
        <BaseButton v-else class="aside" :icon="RotateCcw" label="Rétablir" quiet :disabled="!changed" @click="restore" />
      </header>
      <WheelDrawing class="wheel" :describe="button => describe(preferences.buttons[button])" :names @choose="chosen = $event" />
      <ConsoleDrawing :describe="button => describe(preferences.buttons[button])" :names @choose="chosen = $event" />
    </template>
  </div>
</template>

<style scoped>
.buttons {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: var(--space-3) 0;
}
header {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-3);
  height: var(--touch);
}
h2 {
  font-size: 30px;
  font-weight: 500;
}
header p {
  color: var(--text-dim);
}
.back {
  margin: 0 calc(-1 * var(--space-1)) 0 -20px;
}
.aside {
  margin: 0 calc(-1 * var(--space-3)) 0 auto;
}
.wheel {
  margin: 20px 0 48px;
}
.choice {
  flex: 1;
  margin-top: var(--space-2);
}
</style>
