import type { CommandResult } from './commands'
import type { SignalPatch } from './signals'

/** Bump when a message changes in a way an older client cannot read. */
export const PROTOCOL_VERSION = 2

/**
 * Numbers and texts go out together, on this beat, each at its own rate, numbers rounded to their `step`: every message wakes the
 * screen up. Booleans, choices and values that come or go never wait.
 */
export const BEAT_HZ = 10

/** Car (simulator today, our box tomorrow) to screen, on `/car`. Text frames of JSON over one WebSocket. */
export type CarMessage =
  | { type: 'hello'; version: number; name: string; software: string }
  /** Changed values only. The first one after `hello` holds every signal. */
  | { type: 'signals'; values: SignalPatch }
  | { type: 'result'; id: number; result: CommandResult }

/** Screen to car, and screen to head unit. A `ping` is answered by an `ok` result. */
export type ScreenMessage = { type: 'command'; id: number; name: string; args: unknown } | { type: 'ping'; id: number }
