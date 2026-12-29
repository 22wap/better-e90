import type { AnyValue } from '@e90/protocol'

/** A list of moments to replay, stored as JSON in `apps/simulator/scenarios/`. */
export type Scenario = {
  label: string
  description: string
  /** Starts over once `duration` is reached. */
  loop?: boolean
  /** Seconds. */
  duration: number
  steps: Step[]
}

export type Step = {
  /** Seconds since the start of the scenario. */
  at: number
  /** What the driver or the weather does, e.g. `{ "drive.throttle": 40 }`. */
  inputs?: Record<string, AnyValue>
  /** Seconds taken by number inputs of this step to reach their value. */
  over?: number
  /** Signals held at a value, to fake a fault. */
  force?: Record<string, AnyValue>
  /** Signals given back to the simulation. */
  release?: string[]
  command?: { name: string; args: Record<string, AnyValue> }
}
