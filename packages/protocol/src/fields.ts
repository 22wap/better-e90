/** Describes one value: used for signals, command arguments and simulator inputs. */
export type Field =
  | { kind: 'number'; label: string; unit?: string; min: number; max: number; step: number; default: number }
  | { kind: 'boolean'; label: string; default: boolean }
  | { kind: 'enum'; label: string; options: readonly string[]; default: string }
  | { kind: 'text'; label: string; default: string }
  | { kind: 'numbers'; label: string; default: readonly number[] }
  | { kind: 'texts'; label: string; default: readonly string[] }

export type FieldMap = Readonly<Record<string, Field>>

export type FieldValue<F extends Field> = F extends { kind: 'number' }
  ? number
  : F extends { kind: 'boolean' }
    ? boolean
    : F extends { kind: 'enum'; options: readonly (infer O)[] }
      ? O
      : F extends { kind: 'text' }
        ? string
        : F extends { kind: 'numbers' }
          ? readonly number[]
          : F extends { kind: 'texts' }
            ? readonly string[]
            : never

export type AnyValue = number | boolean | string | readonly number[] | readonly string[]

type NumberOptions = { unit?: string; min: number; max: number; step?: number; default?: number }

export const num = (label: string, o: NumberOptions) => ({
  kind: 'number' as const,
  label,
  unit: o.unit,
  min: o.min,
  max: o.max,
  step: o.step ?? 1,
  default: o.default ?? Math.max(o.min, 0),
})
export const bool = (label: string, initial = false) => ({ kind: 'boolean' as const, label, default: initial })
export const oneOf = <const O extends readonly [string, ...string[]]>(label: string, options: O, initial: O[number] = options[0]) => ({
  kind: 'enum' as const,
  label,
  options: options as readonly O[number][],
  default: initial as string,
})
export const text = (label: string, initial = '') => ({ kind: 'text' as const, label, default: initial })
export const numbers = (label: string) => ({ kind: 'numbers' as const, label, default: [] as readonly number[] })
export const texts = (label: string) => ({ kind: 'texts' as const, label, default: [] as readonly string[] })

/** The number to send: no finer than what the field promises, so that a trembling value is not a new one. */
export const atStep = ({ step }: { step: number }, value: number) => Number((Math.round(value / step) * step).toFixed(3))

/** Returns why `value` does not fit `field`, or null when it does. */
export function fieldError(field: Field, value: unknown): string | null {
  switch (field.kind) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'expected a finite number'
      return value < field.min || value > field.max ? `expected ${field.min}..${field.max}` : null
    case 'boolean':
      return typeof value === 'boolean' ? null : 'expected a boolean'
    case 'enum':
      return typeof value === 'string' && field.options.includes(value) ? null : `expected one of ${field.options.join(', ')}`
    case 'text':
      return typeof value === 'string' ? null : 'expected a string'
    case 'numbers':
      return Array.isArray(value) && value.every(v => typeof v === 'number') ? null : 'expected a list of numbers'
    case 'texts':
      return Array.isArray(value) && value.every(v => typeof v === 'string') ? null : 'expected a list of strings'
  }
}
