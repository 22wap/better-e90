import type { CommandArgs, CommandName, FieldMap, FieldValue, SignalKey, SignalValue } from '@e90/protocol'
import type { Drivetrain } from './drivetrain'
import type { Surroundings } from './surroundings'

export type InputValues<I extends FieldMap> = { [K in keyof I]: FieldValue<I[K]> }

/** What a system may do during a step or a command. */
export type Context<I extends FieldMap = FieldMap> = {
  /** Seconds since the last step. */
  dt: number
  /** Simulated seconds since the start. */
  time: number
  /** Current value of any signal, forced values included. */
  get<K extends SignalKey>(key: K): SignalValue<K>
  /** Writes a signal this system owns. Numbers are clamped to their range; a forced signal keeps its forced value. */
  set<K extends SignalKey>(key: K, value: SignalValue<K>): void
  /** This system's own inputs: what the driver or the weather does. */
  inputs: Readonly<InputValues<I>>
  setInput<K extends keyof I>(key: K, value: InputValues<I>[K]): void
}

/** Returns nothing when done, or the reason the car would not do it. */
export type CommandHandler<N extends CommandName, I extends FieldMap> = (args: CommandArgs<N>, ctx: Context<I>) => string | void

export type SystemInstance<I extends FieldMap> = {
  step(ctx: Context<I>): void
  commands?: { [N in CommandName]?: CommandHandler<N, I> }
}

/** What parts of the car share physically and the car never publishes. */
export type Mechanics = { drivetrain: Drivetrain; /** It gives no current any more. */ alternatorDead: boolean; surroundings: Surroundings }

/** One part of the car. It owns the signals of its domain and reads the others through `ctx.get`. */
export type System<I extends FieldMap = FieldMap> = {
  name: string
  label: string
  /** Handles offered to the control panel and to scenarios, addressed as `<system name>.<input>`. */
  inputs: I
  /** Called at start and on reset: keep private state inside. */
  create(mechanics: Mechanics): SystemInstance<I>
}

export const defineSystem = <const I extends FieldMap>(system: System<I>): System<I> => system

/** Moves `current` towards `target`, covering 63 % of the gap every `seconds`. */
export const approach = (current: number, target: number, seconds: number, dt: number) =>
  target + (current - target) * Math.exp(-dt / seconds)

/** Moves `current` towards `target` by at most `rate` per second. */
export const ramp = (current: number, target: number, rate: number, dt: number) =>
  current < target ? Math.min(target, current + rate * dt) : Math.max(target, current - rate * dt)
