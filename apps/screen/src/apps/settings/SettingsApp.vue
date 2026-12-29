<script lang="ts">
import { ref } from 'vue'

type SectionName = 'phone' | 'wifi' | 'box' | 'screen' | 'car' | 'navigation' | 'about'
/** Outlives the app: coming back finds the page that was left. */
const current = ref<SectionName>('phone')
</script>

<script setup lang="ts">
import { Bluetooth, Car, Cpu, Info, Monitor, Navigation, Wifi } from 'lucide-vue-next'
import { computed, type Component } from 'vue'
import { version } from '../../../package.json'
import { useBox } from '../../car'
import { useBluetooth, useDisplay, useWifi } from '../../device'
import { usePreferences } from '../../preferences/preferences'
import { paintName } from './colour'
import AboutSection from './sections/AboutSection.vue'
import BoxSection from './sections/BoxSection.vue'
import CarSection from './sections/CarSection.vue'
import NavigationSection from './sections/NavigationSection.vue'
import PhoneSection from './sections/PhoneSection.vue'
import ScreenSection from './sections/ScreenSection.vue'
import WifiSection from './sections/WifiSection.vue'

const { bluetooth, phone } = useBluetooth()
const { wifi, network } = useWifi()
const { brightness } = useDisplay()
const { status } = useBox()
const preferences = usePreferences()

const boxTexts = { online: 'En liaison', connecting: 'Pas de réponse', incompatible: 'Version incompatible' }

type Section = { name: SectionName; label: string; summary: string; icon: Component; view: Component }
const sections = computed<Section[]>(() => [
  {
    name: 'phone',
    label: 'Téléphone',
    summary: !bluetooth.value ? 'Indisponible' : !bluetooth.value.enabled ? 'Bluetooth coupé' : (phone.value?.name ?? 'Aucun connecté'),
    icon: Bluetooth,
    view: PhoneSection,
  },
  {
    name: 'wifi',
    label: 'Wi-Fi',
    summary: !wifi.value ? 'Indisponible' : !wifi.value.enabled ? 'Coupé' : (network.value?.name ?? 'Aucun réseau'),
    icon: Wifi,
    view: WifiSection,
  },
  { name: 'box', label: 'Boîtier', summary: boxTexts[status.value], icon: Cpu, view: BoxSection },
  {
    name: 'screen',
    label: 'Écran',
    summary: brightness.value === null ? 'Animation, veille' : `Luminosité ${Math.round(brightness.value)} %`,
    icon: Monitor,
    view: ScreenSection,
  },
  { name: 'car', label: 'Voiture', summary: paintName(preferences.carColour), icon: Car, view: CarSection },
  {
    name: 'navigation',
    label: 'Navigation',
    summary: preferences.mapOrientation === 'north' ? 'Nord en haut' : 'Sens de la marche',
    icon: Navigation,
    view: NavigationSection,
  },
  { name: 'about', label: 'À propos', summary: `Version ${version}`, icon: Info, view: AboutSection },
])
const shown = computed(() => sections.value.find(({ name }) => name === current.value)!)
</script>

<template>
  <section class="settings" aria-label="Réglages">
    <nav>
      <button
        v-for="{ name, label, summary, icon } in sections"
        :key="name"
        type="button"
        :class="{ current: name === current }"
        :aria-current="name === current ? 'page' : undefined"
        @click="current = name"
      >
        <component :is="icon" class="icon" :size="32" :stroke-width="1.75" aria-hidden="true" />
        <span class="text">
          <span class="label">{{ label }}</span>
          <span class="summary">{{ summary }}</span>
        </span>
      </button>
    </nav>
    <main>
      <component :is="shown.view" :key="shown.name" />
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
  padding: var(--space-2);
  border-right: 1px solid var(--line);
}
nav button {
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
