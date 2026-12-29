import { ChartSpline, Music, Settings } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { AppName } from '../stage/stage'

/** The apps in the order of the side bar, without their views: what lies inside an app may read it too. */
export const appCatalogue: readonly { name: AppName; label: string; icon: Component }[] = [
  { name: 'media', label: 'Musique', icon: Music },
  { name: 'data', label: 'Données', icon: ChartSpline },
  { name: 'settings', label: 'Réglages', icon: Settings },
]
