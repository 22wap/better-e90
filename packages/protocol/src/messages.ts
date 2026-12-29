import type { CommandResult } from './commands'
import type { SignalPatch } from './signals'

/** Bump when a message changes in a way an older client cannot read. */
export const PROTOCOL_VERSION = 1

/** Car (simulator today, our box tomorrow) to screen. Text frames of JSON over one WebSocket. */
export type CarMessage =
  | { type: 'hello'; version: number; source: 'simulator' | 'box' }
  /** Changed values only. The first one after `hello` holds every signal. */
  | { type: 'signals'; values: SignalPatch }
  | { type: 'result'; id: number; result: CommandResult }

/** Screen to car. */
export type ScreenMessage = { type: 'command'; id: number; name: string; args: unknown }
