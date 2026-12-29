import type { AnyValue, CommandResult, FieldMap, SignalKey, SignalValues } from '@e90/protocol'
import type { LinkFaults } from './feed'

/** Private to the simulator: how the control panel drives the fake car. The screen must never use it. */
export type PanelMessage =
  | { type: 'input'; path: string; value: AnyValue }
  | { type: 'force'; key: SignalKey; value: AnyValue }
  /** Without key: everything forced. */
  | { type: 'release'; key?: SignalKey }
  | { type: 'command'; name: string; args: Record<string, AnyValue> }
  | { type: 'play'; scenario: string }
  | { type: 'stop' }
  | { type: 'reset' }
  /** 0 pauses, 1 is real time. */
  | { type: 'pace'; factor: number }
  | { type: 'link'; faults: LinkFaults }

export type SimulatorMessage =
  | {
      type: 'describe'
      systems: { name: string; label: string; inputs: FieldMap }[]
      scenarios: { name: string; label: string; description: string; duration: number }[]
    }
  | {
      type: 'state'
      time: number
      pace: number
      signals: SignalValues
      inputs: Record<string, AnyValue>
      forced: SignalKey[]
      faults: LinkFaults
      scenario: { name: string; elapsed: number; duration: number } | null
      screens: number
    }
  | { type: 'command'; from: 'screen' | 'panel'; name: string; args: unknown; result: CommandResult }
  | { type: 'error'; message: string }
