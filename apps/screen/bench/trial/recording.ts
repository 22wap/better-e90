import type { DeviceState, SignalPatch } from '@e90/protocol'
import type { Place } from '../../src/navigation'
import type { ValhallaAnswer } from '../../src/navigation/engines/valhalla'

/** Milliseconds since the start of its part, and what the car or the head unit said then. */
export type Heard = [at: number, from: 'car', values: SignalPatch] | [at: number, from: 'device', state: Partial<DeviceState>]

/** Written by `record.ts`. */
export type Recording = {
  destination: Place
  /** What the routing service answered. */
  route: ValhallaAnswer
  /** Engine running, not moving. Starts with everything there is to know, and can be played again and again. */
  parked: Heard[]
  /** From the handbrake let go to a standstill, engine running. */
  drive: Heard[]
}
