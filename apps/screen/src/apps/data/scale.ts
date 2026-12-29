/** Graduations from `min` to `max`, both included, every `step`. */
export type Scale = { min: number; max: number; step: number }

/** The next round number at or above `value`: 1, 2 or 5 times a power of ten. */
function round(value: number) {
  const power = 10 ** Math.floor(Math.log10(value) + 1e-9)
  const lead = value / power
  return (lead <= 1.0001 ? 1 : lead <= 2.0001 ? 2 : lead <= 5.0001 ? 5 : 10) * power
}

/**
 * Fits an axis to what was seen, between the bounds of the value. Zero stays in sight when the bounds include it,
 * and a value that hardly moves is not blown up to fill the height.
 */
export function fitScale(low: number, high: number, bounds: { min: number; max: number }, intervals: number): Scale {
  // Left and right are only comparable around a zero in the middle.
  const symmetrical = bounds.min === -bounds.max
  if (symmetrical) low = -(high = Math.max(-low, high, 0))
  const zero = bounds.min <= 0 && bounds.max >= 0
  let bottom = Math.min(bounds.max, Math.max(bounds.min, zero ? Math.min(0, low) : low))
  let top = Math.min(bounds.max, Math.max(bounds.min, zero ? Math.max(0, high) : high))
  const least = (bounds.max - bounds.min) / 8
  if (top - bottom < least) {
    if (zero && !symmetrical && bottom === 0) top = least
    else if (zero && !symmetrical && top === 0) bottom = -least
    else {
      const middle = (top + bottom) / 2
      bottom = middle - least / 2
      top = middle + least / 2
    }
  }
  for (let step = round((top - bottom) / intervals); ; step = round(step * 1.5)) {
    const min = Math.floor(bottom / step + 1e-6)
    const max = Math.ceil(top / step - 1e-6)
    if (max - min <= intervals) return { min: min * step, max: max * step, step }
    // One interval cannot hold both signs around a zero that stays in sight.
    if (intervals === 1 && min === -1 && max === 1) return { min: -step, max: step, step: 2 * step }
  }
}

export const digitsOf = ({ step }: Scale) => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2)

export function graduations({ min, max, step }: Scale) {
  return Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step)
}

export const shareOf = (value: number, { min, max }: { min: number; max: number }) => Math.min(1, Math.max(0, (value - min) / (max - min)))

export const windows = [30, 60, 120, 300, 600] as const
export type WindowSeconds = (typeof windows)[number]

const timeSteps: Record<WindowSeconds, number> = { 30: 10, 60: 15, 120: 30, 300: 60, 600: 120 }

export function spanText(seconds: number) {
  if (seconds < 60) return `${seconds} s`
  const rest = seconds % 60
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest}` : ''}`
}

/** Marks of a time axis that ends now: `share` goes from 0 (oldest) to 1 (now). */
export function timeMarks(seconds: WindowSeconds) {
  const step = timeSteps[seconds]
  return Array.from({ length: seconds / step }, (_, index) => {
    const ago = seconds - index * step
    return { share: 1 - ago / seconds, text: `−${spanText(ago)}` }
  })
}
