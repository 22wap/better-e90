export const DASH = '–'

const formats = [0, 1, 2].map(
  digits => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: 'negative' }),
)

export type Digits = 0 | 1 | 2

/** French number, or a dash when the car does not give it. The font has neither the thin space nor a wide enough hyphen. */
export const formatNumber = (value: number | null, digits: Digits = 0) =>
  value === null ? DASH : formats[digits]!.format(value).replaceAll('\u202f', '\u00a0').replace('-', '−')

export function formatDuration(seconds: number | null) {
  if (seconds === null) return DASH
  const minutes = Math.floor(seconds / 60)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}
