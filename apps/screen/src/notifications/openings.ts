import type { Opening, WindowName } from '../car'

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

const MAX_NAMES = 2

export const capitalise = (text: string) => text[0]!.toUpperCase() + text.slice(1)

/** One line, whatever the number. */
export function describeOpen(names: readonly string[]) {
  const [first] = names
  if (names.length === 1) return `${capitalise(first!)} ${first === 'capot' || first === 'coffre' ? 'ouvert' : 'ouverte'}`
  const more = names.length - MAX_NAMES
  return `Ouvert : ${names.slice(0, MAX_NAMES).join(', ')}${more > 0 ? ` et ${more}\u00a0${more === 1 ? 'autre' : 'autres'}` : ''}`
}
