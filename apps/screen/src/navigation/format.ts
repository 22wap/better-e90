import { formatDuration, formatNumber } from '../ui/format'

export type Reading = { value: string; unit: string }

/** Rounded the way one says it aloud: 12 km, 2,4 km, 950 m, 50 m. */
export function roundDistance(metres: number): Reading {
  const rounded = Math.max(50, Math.round(metres / 50) * 50)
  if (rounded < 1000) return { value: formatNumber(rounded), unit: 'm' }
  const kilometres = metres / 1000
  return { value: formatNumber(kilometres, kilometres < 9.95 ? 1 : 0), unit: 'km' }
}

/** null: the manoeuvre is now. */
export const distanceBefore = (metres: number) => (metres < 30 ? null : roundDistance(metres))

export function formatDistance(metres: number) {
  const { value, unit } = roundDistance(metres)
  return `${value}\u00a0${unit}`
}

export const formatTravelTime = (seconds: number) => formatDuration(Math.max(1, Math.round(seconds / 60)) * 60)

/** For large figures: the minutes and their unit apart. From one hour on, all of it is the value. */
export function travelTime(seconds: number): Reading {
  const [value, unit] = formatTravelTime(seconds).split(' min')
  return { value: value!, unit: unit === undefined ? '' : 'min' }
}

const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
export const formatClock = (date: Date) => clock.format(date)
