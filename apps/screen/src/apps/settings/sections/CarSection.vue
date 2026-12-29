<script setup lang="ts">
import { ArrowLeft, Check, SlidersHorizontal } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { usePreferences, type ButtonAction } from '../../../preferences/preferences'
import BaseButton from '../../../ui/BaseButton.vue'
import { buttonActions } from '../button-actions'
import { paintName, paints, toHex, toHsl, type Hsl } from '../colour'
import SettingGroup from '../controls/SettingGroup.vue'
import SettingRow from '../controls/SettingRow.vue'
import SliderField from '../controls/SliderField.vue'
import ToggleRow from '../controls/ToggleRow.vue'
import TwoColumns from '../controls/TwoColumns.vue'

const buttons = [1, 2, 3, 4, 6] as const
const preferences = usePreferences()

/** The button whose action is being chosen. */
const edited = ref<(typeof buttons)[number] | null>(null)

function assign(action: ButtonAction) {
  if (edited.value) preferences.consoleButtons[edited.value] = action
  edited.value = null
}

/** The colour being mixed by hand. Kept apart from the saved one: a grey has no hue to remember. */
const mixed = ref<Hsl | null>(null)

function mix(change: Partial<Hsl>) {
  mixed.value = { ...mixed.value!, ...change }
  preferences.carColour = toHex(mixed.value)
}

const tracks = computed(() => {
  const { hue, saturation, lightness } = mixed.value!
  const scale = (colours: Hsl[]) => `linear-gradient(to right, ${colours.map(toHex).join(', ')})`
  return {
    hue: scale([0, 60, 120, 180, 240, 300, 360].map(at => ({ hue: at, saturation: 80, lightness: 45 }))),
    saturation: scale([0, 100].map(at => ({ hue, saturation: at, lightness }))),
    lightness: scale([0, 50, 100].map(at => ({ hue, saturation, lightness: at }))),
  }
})
</script>

<template>
  <TwoColumns>
    <template #left>
      <SettingGroup v-if="mixed" title="Couleur libre">
        <template #aside><BaseButton :icon="ArrowLeft" label="Couleurs BMW" quiet @click="mixed = null" /></template>
        <div class="sample" :style="{ background: preferences.carColour }" />
        <SliderField
          label="Teinte"
          :shown="`${mixed.hue}°`"
          :max="360"
          :track="tracks.hue"
          :model-value="mixed.hue"
          @update:model-value="hue => mix({ hue })"
        />
        <SliderField
          label="Intensité"
          :shown="`${mixed.saturation} %`"
          :max="100"
          :track="tracks.saturation"
          :model-value="mixed.saturation"
          @update:model-value="saturation => mix({ saturation })"
        />
        <SliderField
          label="Clarté"
          :shown="`${mixed.lightness} %`"
          :max="100"
          :track="tracks.lightness"
          :model-value="mixed.lightness"
          @update:model-value="lightness => mix({ lightness })"
        />
      </SettingGroup>
      <template v-else>
        <SettingGroup title="Couleur de la voiture">
          <template #aside
            ><span class="paint-name">{{ paintName(preferences.carColour) }}</span></template
          >
          <div class="paints">
            <button
              v-for="{ name, code, colour } in paints"
              :key="code"
              type="button"
              :aria-label="`${name}, code ${code}`"
              :aria-pressed="colour === preferences.carColour"
              :class="{ chosen: colour === preferences.carColour }"
              @click="preferences.carColour = colour"
            >
              <span class="paint" :style="{ background: colour }" />
            </button>
            <button
              type="button"
              aria-label="Couleur libre"
              :class="{ chosen: paintName(preferences.carColour) === 'Couleur libre' }"
              @click="mixed = toHsl(preferences.carColour)"
            >
              <span class="paint free"><SlidersHorizontal :size="30" :stroke-width="1.75" aria-hidden="true" /></span>
            </button>
          </div>
        </SettingGroup>
        <SettingGroup title="Notifications">
          <ToggleRow
            label="Ouvrants"
            detail="Porte, coffre ou vitre restés ouverts"
            :on="preferences.notifyOpenings"
            :set="on => void (preferences.notifyOpenings = on)"
          />
          <ToggleRow
            label="Alertes de la voiture"
            detail="Les messages du compteur"
            :on="preferences.notifyAlerts"
            :set="on => void (preferences.notifyAlerts = on)"
          />
        </SettingGroup>
      </template>
    </template>
    <template #right>
      <SettingGroup v-if="edited" :title="`Bouton ${edited}`">
        <template #aside><BaseButton :icon="ArrowLeft" label="Tous les boutons" quiet @click="edited = null" /></template>
        <div class="actions">
          <button
            v-for="({ label, icon }, action) in buttonActions"
            :key="action"
            type="button"
            :aria-pressed="preferences.consoleButtons[edited] === action"
            :class="{ chosen: preferences.consoleButtons[edited] === action }"
            @click="assign(action)"
          >
            <component :is="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
            <span>{{ label }}</span>
            <Check v-if="preferences.consoleButtons[edited] === action" class="check" :size="28" :stroke-width="1.75" aria-hidden="true" />
          </button>
        </div>
      </SettingGroup>
      <SettingGroup v-else title="Boutons de la console">
        <SettingRow
          v-for="button in buttons"
          :key="button"
          :label="buttonActions[preferences.consoleButtons[button]].label"
          :detail="button === 1 ? 'Bouton 1, appui long : éteint l’écran' : `Bouton ${button}`"
          :icon="buttonActions[preferences.consoleButtons[button]].icon"
        >
          <BaseButton label="Changer" :aria-label="`Changer le bouton ${button}`" @click="edited = button" />
        </SettingRow>
        <p class="note">Le bouton 5 reste celui du stop-start.</p>
      </SettingGroup>
    </template>
  </TwoColumns>
</template>

<style scoped>
.paint-name {
  color: var(--text-dim);
}
.paints {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--space-1) 0;
  margin: 0 -8px;
}
.paints button {
  display: grid;
  place-items: center;
  height: 96px;
}
.paint {
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.18);
}
.free {
  background: var(--button);
}
.chosen .paint {
  outline: 3px solid var(--amber);
  outline-offset: 5px;
}
.sample {
  height: 96px;
  margin-bottom: var(--space-3);
  border-radius: var(--radius);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.18);
}
.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: var(--space-3);
}
.actions button {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: 92px;
  padding: 0;
  border-top: 1px solid var(--line);
  font-weight: 500;
}
.actions .chosen {
  color: var(--amber);
}
.check {
  margin-left: auto;
}
</style>
