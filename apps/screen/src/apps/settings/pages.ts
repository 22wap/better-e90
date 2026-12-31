import { AudioLines, Bluetooth, Car, Cpu, Info, LayoutGrid, Monitor, Navigation, Route, SquareParking, Wifi } from 'lucide-vue-next'

/** The pages of the settings, in the order they are listed. */
export const settingsPages = [
  { view: 'phone', label: 'Téléphone', icon: Bluetooth },
  { view: 'wifi', label: 'Wi-Fi', icon: Wifi },
  { view: 'navigation', label: 'Navigation', icon: Navigation },
  { view: 'trips', label: 'Trajets', icon: Route },
  { view: 'parking', label: 'Stationnement', icon: SquareParking },
  { view: 'sound', label: 'Musique et voix', icon: AudioLines },
  { view: 'buttons', label: 'Boutons', icon: LayoutGrid },
  { view: 'screen', label: 'Écran', icon: Monitor },
  { view: 'car', label: 'Voiture', icon: Car },
  { view: 'box', label: 'Boîtier', icon: Cpu },
  { view: 'about', label: 'À propos', icon: Info },
] as const

export type SettingsPage = (typeof settingsPages)[number]['view']
