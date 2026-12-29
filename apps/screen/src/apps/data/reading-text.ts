import type { AnyValue } from '@e90/protocol'
import { readings, type Reading, type ReadingKey } from '../../car'
import { DASH, formatDuration, formatNumber } from '../../ui/format'

const special: { readonly [K in ReadingKey]?: (value: AnyValue) => string } = {
  'trip.duration': value => formatDuration(value as number),
  'alerts.faultCodes': value => (value as readonly string[]).join(', ') || 'Aucun',
  'power.clock': value => (value as string).slice(11, 16),
}

/** Without its unit. */
export function readingText({ key, kind, digits, options }: Reading, value: AnyValue | null): string {
  if (value === null) return DASH
  if (special[key]) return special[key](value)
  if (kind === 'number') return formatNumber(value as number, digits)
  if (kind === 'boolean') return value ? 'Oui' : 'Non'
  if (kind === 'enum') return options[value as string]!
  if (Array.isArray(value)) return value.join(', ') || 'Aucune'
  return (value as string) || 'Aucune'
}

/** '' when the text says it all. */
export const unitOf = ({ key, unit }: Reading) => (special[key] ? '' : unit)

/** How many characters its texts take at most, so that a figure never changes size. */
export function longestText(reading: Reading) {
  if (special[reading.key]) return 7
  if (reading.kind === 'number') return Math.max(...[reading.min, reading.max].map(value => formatNumber(value, reading.digits).length))
  if (reading.kind === 'enum') return Math.max(...Object.values(reading.options).map(({ length }) => length))
  return reading.kind === 'boolean' ? 3 : 12
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Every word must be found in the name, the unit or the domain of the value, whatever the accents. */
export function searchReadings(query: string, domainNames: Readonly<Record<string, string>>): Reading[] {
  const words = plain(query).split(/[\s’']+/).filter(Boolean)
  return Object.values(readings).filter(({ label, fullName, unit, domain }) => {
    const text = plain(`${label} ${fullName} ${unit} ${domainNames[domain]}`)
    return words.every(word => text.includes(word))
  })
}
