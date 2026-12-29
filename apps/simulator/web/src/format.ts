import type { AnyValue, Confidence, Field, Source } from '@e90/protocol'
import { optionLabel } from './options'

const formats = new Map<number, Intl.NumberFormat>()

export function formatNumber(value: number, step: number) {
  let format = formats.get(step)
  if (!format) {
    const digits = String(step).split('.')[1]?.length ?? 0
    format = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits, signDisplay: 'negative' })
    formats.set(step, format)
  }
  return format.format(value)
}

export function formatValue(field: Field, value: AnyValue): string {
  if (field.kind === 'number') return formatNumber(value as number, field.step) + (field.unit ? `\u00a0${field.unit}` : '')
  if (typeof value === 'boolean') return value ? 'oui' : 'non'
  if (Array.isArray(value)) return value.join(', ') || 'aucun'
  return field.kind === 'enum' ? optionLabel(value as string) : String(value)
}

export const formatLabel = (field: Field) => (field.kind === 'number' && field.unit ? `${field.label} (${field.unit})` : field.label)

export function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

export function describeSource(source: Source): string {
  switch (source.via) {
    case 'broadcast':
      return `trame ${source.frame}`
    case 'diagnostic':
      return `${source.unit} ${source.id}`
    case 'derived':
      return `calculé : ${source.from}`
    case 'box':
      return 'boîtier'
  }
}

export const confidences: Record<Confidence, { label: string; meaning: string }> = {
  bench: { label: 'vérifié', meaning: 'Publié et vérifié sur un banc E90 LCI' },
  documented: { label: 'publié', meaning: 'Publié, jamais vérifié sur cette voiture' },
  assumed: { label: 'supposé', meaning: 'Plausible, aucun décodage trouvé' },
}

/** Lower case without accents, so that a filter finds « Température » from « temp » or « temperature ». */
export const searchable = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
