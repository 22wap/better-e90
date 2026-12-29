import { ChartSpline, Map, Music, Settings } from 'lucide-vue-next'
import { defineAsyncComponent, type Component } from 'vue'
import type { AppName } from '../stage/stage'
import MapApp from './map/MapApp.vue'
import MediaApp from './media/MediaApp.vue'

export type App = {
  name: AppName
  label: string
  icon: Component
  view: Component
  /** The app draws over the living map instead of hiding it. */
  overMap?: boolean
}

export const apps: readonly App[] = [
  { name: 'map', label: 'Carte', icon: Map, view: MapApp, overMap: true },
  { name: 'media', label: 'Musique', icon: Music, view: MediaApp },
  { name: 'data', label: 'Données', icon: ChartSpline, view: defineAsyncComponent(() => import('./data/DataApp.vue')) },
  { name: 'settings', label: 'Réglages', icon: Settings, view: defineAsyncComponent(() => import('./settings/SettingsApp.vue')) },
]
