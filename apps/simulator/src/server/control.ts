import type { AnyValue, CommandResult, DeviceState, FieldMap, SignalKey, SignalValues } from '@e90/protocol'
import type { Obstacle, Pose } from '../engine/surroundings'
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
  | { type: 'headUnit'; action: HeadUnitAction }

/** What happens to the simulated head unit: a hand on it, a phone nearby, the sky above. */
export type HeadUnitAction =
  /** The physical button. */
  | { do: 'power'; on: boolean }
  /** `stop`: nothing left to play, the topic becomes null. */
  | { do: 'media'; press: 'play' | 'pause' | 'next' | 'previous' | 'stop' }
  /** Without `which`, the usual phone comes back. `basic` has neither CarPlay nor Android Auto. */
  | { do: 'phone'; event: 'connect'; which?: 'iphone' | 'android' | 'basic' }
  /** `ask`: an unknown phone asks to be paired. */
  | { do: 'phone'; event: 'disconnect' | 'ask' }
  /** From the head unit's own app, not from the screen. */
  | { do: 'projection'; open: boolean }
  | { do: 'satellites'; visible: boolean }
  /** The reversing camera. `frozen`: still connected, but its picture does not come any more. */
  | { do: 'camera'; plugged: boolean; frozen?: boolean }
  /** `road`: driven from there on, starting at that very place. */
  | { do: 'moveTo'; longitude: number; latitude: number; road?: [number, number][] }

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
      /** Around the car, seen from above. */
      surroundings: { pose: Pose; obstacles: readonly Obstacle[] }
      headUnit: DeviceState & { satellites: boolean; followingRoute: boolean; cameraFrozen: boolean }
    }
  | { type: 'command'; from: 'screen' | 'panel'; to: 'car' | 'headUnit'; name: string; args: unknown; result: CommandResult }
  | { type: 'error'; message: string }
