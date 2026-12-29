import { Ban, Car, ChartSpline, Map, Monitor, Music, Play, Settings, SkipBack, SkipForward } from 'lucide-vue-next'
import type { Component } from 'vue'
import type { ButtonAction } from '../../preferences/preferences'

export const buttonActions: Record<ButtonAction, { label: string; icon: Component }> = {
  home: { label: 'Accueil', icon: Car },
  map: { label: 'Carte', icon: Map },
  media: { label: 'Musique', icon: Music },
  data: { label: 'Données', icon: ChartSpline },
  settings: { label: 'Réglages', icon: Settings },
  playPause: { label: 'Lecture, pause', icon: Play },
  nextTrack: { label: 'Titre suivant', icon: SkipForward },
  previousTrack: { label: 'Titre précédent', icon: SkipBack },
  screenOff: { label: 'Éteindre l’écran', icon: Monitor },
  none: { label: 'Rien', icon: Ban },
}
