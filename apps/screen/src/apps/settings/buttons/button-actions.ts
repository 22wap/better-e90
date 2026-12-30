import {
  Ban,
  BriefcaseBusiness,
  CarFront,
  ChevronLeft,
  ChevronRight,
  House,
  MapPin,
  Mic,
  MonitorOff,
  Music,
  Play,
  SkipBack,
  SkipForward,
  Smartphone,
  SquareParking,
} from 'lucide-vue-next'
import { computed, type Component } from 'vue'
import { useTargets } from '../../../actions/targets'
import { useProjection } from '../../../device'
import { usePreferences, type ButtonAction } from '../../../preferences/preferences'
import type { AppName } from '../../../stage/stage'
import { appCatalogue } from '../../catalogue'
import { settingsPages } from '../pages'

export type Choice = { action: ButtonAction; label: string; detail?: string; icon: Component }
export type Family = { name: string; label: string; icon: Component; choices: Choice[] }

export const nothing: Choice = { action: { do: 'none' }, label: 'Rien', icon: Ban }

export function sameAction(a: ButtonAction, b: ButtonAction) {
  if (a.do === 'open') return b.do === 'open' && a.app === b.app && a.view === b.view
  if (a.do === 'goTo') return b.do === 'goTo' && a.place === b.place
  return a.do === b.do
}

/** Everything a button can be set to, sorted for the driver. */
export function useButtonActions() {
  const preferences = usePreferences()
  const targets = useTargets()
  const { name: phoneScreen } = useProjection()

  function placesOf(name: AppName): Choice[] {
    const app = appCatalogue.find(other => other.name === name)!
    return targets.value
      .filter(target => target.app === name)
      .map(({ view, label }) => ({
        action: { do: 'open', app: name, view },
        // Listed beside the playback buttons, which bear much the same names.
        label: name === 'media' && view !== null ? `Page ${label}` : label,
        detail: view === null ? 'Sur la dernière page vue' : undefined,
        icon: (name === 'settings' && settingsPages.find(page => page.view === view)?.icon) || app.icon,
      }))
  }
  const trip = (place: 'home' | 'work', label: string, icon: Component): Choice => ({
    action: { do: 'goTo', place },
    label,
    detail: preferences[place]?.name ?? 'Adresse pas encore définie',
    icon,
  })

  const families = computed<Family[]>(() => [
    {
      name: 'go',
      label: 'Accueil et trajets',
      icon: CarFront,
      choices: [
        { action: { do: 'home' }, label: 'Accueil', icon: CarFront },
        { action: { do: 'parking' }, label: 'Vue de stationnement', detail: 'Caméra et capteurs, à moins de 10 km/h', icon: SquareParking },
        { action: { do: 'plan' }, label: 'Destination', detail: 'Choisir où aller, à l’arrêt', icon: MapPin },
        trip('home', 'Aller au domicile', House),
        trip('work', 'Aller au travail', BriefcaseBusiness),
      ],
    },
    {
      name: 'media',
      label: 'Musique',
      icon: Music,
      choices: [
        { action: { do: 'playPause' }, label: 'Lecture, pause', icon: Play },
        { action: { do: 'nextTrack' }, label: 'Titre suivant', icon: SkipForward },
        { action: { do: 'previousTrack' }, label: 'Titre précédent', icon: SkipBack },
        ...placesOf('media'),
      ],
    },
    ...appCatalogue.filter(({ name }) => name !== 'media').map(({ name, label, icon }) => ({ name, label, icon, choices: placesOf(name) })),
    {
      name: 'voice',
      label: 'Voix et téléphone',
      icon: Mic,
      choices: [
        { action: { do: 'assistant' }, label: 'Assistant vocal', icon: Mic },
        { action: { do: 'projection' }, label: phoneScreen.value ?? 'CarPlay, Android Auto', detail: 'Affiche ou quitte', icon: Smartphone },
      ],
    },
    {
      name: 'display',
      label: 'Écran',
      icon: MonitorOff,
      choices: [
        { action: { do: 'nextScreen' }, label: 'Écran suivant', icon: ChevronRight },
        { action: { do: 'previousScreen' }, label: 'Écran précédent', icon: ChevronLeft },
        { action: { do: 'screenOff' }, label: 'Éteindre l’écran', icon: MonitorOff },
      ],
    },
  ])

  /** A data page may be gone since: the app opens on its first one. */
  const describe = (action: ButtonAction): Choice =>
    families.value.flatMap(({ choices }) => choices).find(choice => sameAction(choice.action, action)) ??
    (action.do === 'open' ? placesOf(action.app)[0]! : nothing)

  return { families, describe }
}
