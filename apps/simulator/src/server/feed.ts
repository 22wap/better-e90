import { atStep, BEAT_HZ, signalKeys, signals, type SignalKey, type SignalPatch } from '@e90/protocol'
import type { Engine } from '../engine/engine'
import { isFitted } from '../engine/systems/parking'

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
  if (!isFitted(key, engine.surroundings)) return false
  const { via } = signals[key].source
  if (via === 'box') return true
  if (via === 'diagnostic') return engine.get('power.terminal') === 'on' || engine.get('power.terminal') === 'cranking'
  return engine.get('power.awake')
}

/** What the driver waits for, or sees blink. The rest goes on the beat. */
const urgent = (key: SignalKey) => signals[key].kind === 'boolean' || signals[key].kind === 'enum'

/** Follows what one screen already knows, and gives only the changes at each signal's own rate. */
export class Feed {
  private readonly sent = new Map<SignalKey, { value: unknown; at: number }>()
  private beat = -1

  /** `now` in seconds of real time. */
  next(engine: Engine, faults: LinkFaults, now: number): SignalPatch | null {
    const patch: Record<string, unknown> = {}
    let changed = false
    const beat = Math.floor(now * BEAT_HZ)
    const onBeat = beat !== this.beat
    this.beat = beat
    for (const key of signalKeys) {
      const last = this.sent.get(key)
      const available = isAvailable(key, engine, faults)
      if (available && last && last.value !== null) {
        const period = 1 / signals[key].hz
        // Half a beat of tolerance: a beat never falls exactly on time.
        if (urgent(key) ? now - last.at < period : !onBeat || now - last.at < period - 0.5 / BEAT_HZ) continue
      }
      const signal = signals[key]
      const value = available ? (signal.kind === 'number' ? atStep(signal, engine.get(key) as number) : engine.get(key)) : null
      if (last && last.value === value) continue
      patch[key] = value
      changed = true
      this.sent.set(key, { value, at: now })
    }
    return changed ? (patch as SignalPatch) : null
  }
}
