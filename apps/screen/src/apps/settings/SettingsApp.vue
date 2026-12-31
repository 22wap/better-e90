<script setup lang="ts">
import { computed, type Component } from 'vue'
import { version } from '../../../package.json'
import { useBox } from '../../car'
import { useBluetooth, useDisplay, useWifi } from '../../device'
import { usePreferences } from '../../preferences/preferences'
import { useStage } from '../../stage/stage'
import { paintName } from './colour'
import { settingsPages, type SettingsPage } from './pages'
import AboutSection from './sections/AboutSection.vue'
import BoxSection from './sections/BoxSection.vue'
import ButtonsSection from './sections/ButtonsSection.vue'
import CarSection from './sections/CarSection.vue'
import NavigationSection from './sections/NavigationSection.vue'
import ParkingSection from './sections/ParkingSection.vue'
import PhoneSection from './sections/PhoneSection.vue'
import ScreenSection from './sections/ScreenSection.vue'
import SoundSection from './sections/SoundSection.vue'
import TripsSection from './sections/TripsSection.vue'
import WifiSection from './sections/WifiSection.vue'

const { bluetooth, phone } = useBluetooth()
const { wifi, network } = useWifi()
const { brightness } = useDisplay()
const { status } = useBox()
const preferences = usePreferences()

const boxTexts = { online: 'En liaison', connecting: 'Pas de réponse', incompatible: 'Version incompatible' }

const proposals = { off: 'Pas de proposition', ask: 'Proposés au départ', start: 'Démarrent tout seuls' }

const views: Record<SettingsPage, Component> = {
  phone: PhoneSection,
  wifi: WifiSection,
  navigation: NavigationSection,
  trips: TripsSection,
  parking: ParkingSection,
  sound: SoundSection,
  buttons: ButtonsSection,
  screen: ScreenSection,
  car: CarSection,
  box: BoxSection,
  about: AboutSection,
}
const summaries = computed<Record<SettingsPage, string>>(() => ({
  phone: !bluetooth.value ? 'Indisponible' : !bluetooth.value.enabled ? 'Bluetooth coupé' : (phone.value?.name ?? 'Aucun connecté'),
  wifi: !wifi.value ? 'Indisponible' : !wifi.value.enabled ? 'Coupé' : (network.value?.name ?? 'Aucun réseau'),
  navigation: preferences.mapOrientation === 'north' ? 'Nord en haut' : 'Sens de la marche',
  trips: proposals[preferences.tripProposal],
  parking: preferences.parkingBeeps ? 'Avec bips' : 'Sans bips',
  sound: preferences.assistantVoice ? 'Réponses à voix haute' : 'Réponses écrites',
  buttons: 'Volant et console',
  screen: brightness.value === null ? 'Animation, veille' : `Luminosité ${Math.round(brightness.value)} %`,
  car: paintName(preferences.carColour),
  box: boxTexts[status.value],
  about: `Version ${version}`,
}))

/** The pages that start a new group in the list. */
const groups: SettingsPage[] = ['navigation', 'buttons', 'box']

const stage = useStage()
const current = computed(() => settingsPages.find(({ view }) => view === stage.views.settings)?.view ?? settingsPages[0].view)
</script>

<template>
  <section class="settings" aria-label="Réglages">
    <nav>
      <button
        v-for="{ view, label, icon } in settingsPages"
        :key="view"
        type="button"
        :class="{ current: view === current, group: groups.includes(view) }"
        :aria-current="view === current ? 'page' : undefined"
        @click="stage.open('settings', view)"
      >
        <component :is="icon" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
        <span class="text">
          <span class="label">{{ label }}</span>
          <span class="summary">{{ summaries[view] }}</span>
        </span>
      </button>
    </nav>
    <main>
      <component :is="views[current]" :key="current" />
    </main>
  </section>
</template>

<style scoped>
.settings {
  display: grid;
  grid-template-columns: 368px 1fr;
}
nav {
  display: grid;
  grid-auto-rows: 1fr;
  padding: 0 var(--space-2);
  border-right: 1px solid var(--line);
}
nav button {
  position: relative;
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 0 20px;
  border-radius: var(--radius);
  text-align: left;
}
.current {
  background: var(--button);
}
.group::before {
  content: '';
  position: absolute;
  inset: -1px 0 auto;
  height: 1px;
  background: var(--line);
}
.current::before,
.current + .group::before {
  content: none;
}
.icon {
  flex: none;
  color: var(--text-dim);
}
.current .icon {
  color: var(--amber);
}
.text {
  min-width: 0;
}
.label,
.summary {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.label {
  font-weight: 500;
}
.summary {
  font-size: var(--type-caption);
  color: var(--text-dim);
}
main {
  min-width: 0;
  height: 720px;
  padding: 0 var(--space-5);
}
/* Shared by every page of the settings. */
main :deep(.note) {
  padding: var(--space-2) 0;
  color: var(--text-dim);
  line-height: 1.35;
}
main :deep(.note.refused) {
  color: var(--red);
}
/* Its label lines up with the title of the other column. */
main :deep(.first > *) {
  min-height: var(--touch);
  margin-bottom: 12px;
  border-top: 0;
}
</style>
