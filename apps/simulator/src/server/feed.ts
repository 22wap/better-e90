import { signalKeys, signals, type SignalKey, type SignalPatch } from '@e90/protocol'
import type { Engine } from '../engine/engine'

/** What goes wrong between the car and the screen. */
export type LinkFaults = {
  /** The box does not answer at all. */
  offline: boolean
  latencyMs: number
  /** Signals the car stops giving. */
  missing: SignalKey[]
}

export const noFaults = (): LinkFaults => ({ offline: false, latencyMs: 0, missing: [] })

/** True when the real car would give this signal in its current state. */
export function isAvailable(key: SignalKey, engine: Engine, faults: LinkFaults) {
  if (faults.missing.includes(key)) return false
  if (engine.isForced(key) || key === 'power.awake') return true
  const { via } = signals[key].source
  if (via === 'box') return true
  if (via === 'diagnostic') return engine.get('power.terminal') === 'on' || engine.get('power.terminal') === 'cranking'
  return engine.get('power.awake')
}

/** Follows what one screen already knows, and gives only the changes at each signal's own rate. */
export class Feed {
  private readonly sent = new Map<SignalKey, { value: unknown; at: number }>()

  /** `now` in seconds of real time. */
  next(engine: Engine, faults: LinkFaults, now: number): SignalPatch | null {
    const patch: Record<string, unknown> = {}
    let changed = false
    for (const key of signalKeys) {
      const last = this.sent.get(key)
      const value = isAvailable(key, engine, faults) ? engine.get(key) : null
      if (last && (last.value === value || (value !== null && last.value !== null && now - last.at < 1 / signals[key].hz))) continue
      patch[key] = value
      changed = true
      this.sent.set(key, { value, at: now })
    }
    return changed ? (patch as SignalPatch) : null
  }
}
