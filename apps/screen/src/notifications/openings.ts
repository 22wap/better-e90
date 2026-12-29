import { computed } from 'vue'
import { useAlerts, useDoors, type Opening, type WindowName } from '../car'

export const openingNames: Record<Opening, string> = {
  frontLeft: 'porte conducteur',
  frontRight: 'porte passager',
  rearLeft: 'porte arrière gauche',
  rearRight: 'porte arrière droite',
  bonnet: 'capot',
  boot: 'coffre',
}
export const windowNames: Record<WindowName, string> = {
  frontLeft: 'vitre conducteur',
  frontRight: 'vitre passager',
  rearLeft: 'vitre arrière gauche',
  rearRight: 'vitre arrière droite',
}

/** What the instrument cluster says of them. 715 and 716 only name a side: the front door is the likely one. */
const openingAlerts: Readonly<Record<number, Opening>> = {
  14: 'frontRight',
  15: 'frontLeft',
  16: 'rearLeft',
  17: 'rearRight',
  18: 'bonnet',
  19: 'boot',
  715: 'frontLeft',
  716: 'frontRight',
}

/** What is open: from its own contact, or from the instrument cluster when that contact says nothing. */
export function findOpenings(contacts: Readonly<Record<Opening, boolean | null>>, alerts: readonly { number: number }[]): Opening[] {
  const told = new Set(alerts.map(({ number }) => openingAlerts[number]))
  return (Object.keys(openingNames) as Opening[]).filter(name => contacts[name] ?? told.has(name))
}

export function useOpenings() {
  const doors = useDoors()
  const { list } = useAlerts()
  return computed(() => {
    const contacts = Object.fromEntries(Object.keys(openingNames).map(name => [name, doors[name as Opening].value])) as Record<Opening, boolean | null>
    return findOpenings(contacts, list.value ?? [])
  })
}

const MAX_NAMES = 2

export const capitalise = (text: string) => text[0]!.toUpperCase() + text.slice(1)

/** One line, whatever the number. */
export function describeOpen(names: readonly string[]) {
  const [first] = names
  if (names.length === 1) return `${capitalise(first!)} ${first === 'capot' || first === 'coffre' ? 'ouvert' : 'ouverte'}`
  const more = names.length - MAX_NAMES
  return `Ouvert : ${names.slice(0, MAX_NAMES).join(', ')}${more > 0 ? ` et ${more}\u00a0${more === 1 ? 'autre' : 'autres'}` : ''}`
}
