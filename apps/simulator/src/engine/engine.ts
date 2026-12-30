import {
  argumentsError,
  commands,
  fieldError,
  isCommandName,
  signalKeys,
  signals,
  type AnyValue,
  type CommandResult,
  type Field,
  type SignalKey,
  type SignalValue,
  type SignalValues,
} from '@e90/protocol'
import { createDrivetrain } from './drivetrain'
import { Surroundings } from './surroundings'
import type { CommandHandler, Context, Mechanics, System, SystemInstance } from './system'

type Running = { system: System; instance: SystemInstance<any>; context: Context<any>; inputs: Record<string, AnyValue> }

/** Physics rate. Fast enough for smooth motion, cheap enough for one core. */
export const STEP_SECONDS = 1 / 50

export class Engine {
  time = 0
  surroundings!: Surroundings
  private values!: SignalValues
  private running!: Running[]
  private readonly forced = new Map<SignalKey, AnyValue>()

  constructor(private readonly systems: readonly System[]) {
    this.reset()
  }

  /** Back to the initial car: default values, nothing forced. */
  reset() {
    this.time = 0
    this.forced.clear()
    this.values = Object.fromEntries(signalKeys.map(key => [key, signals[key].default])) as SignalValues
    this.surroundings = new Surroundings()
    const mechanics: Mechanics = { drivetrain: createDrivetrain(), alternatorDead: false, surroundings: this.surroundings }
    this.running = this.systems.map(system => {
      const inputs = Object.fromEntries(Object.entries(system.inputs).map(([key, field]) => [key, field.default]))
      const context: Context<any> = {
        dt: STEP_SECONDS,
        time: 0,
        get: key => this.values[key],
        set: (key, value) => this.write(key, value),
        inputs,
        setInput: (key, value) => this.setInput(`${system.name}.${String(key)}`, value),
      }
      return { system, instance: system.create(mechanics), context, inputs }
    })
  }

  step(dt = STEP_SECONDS) {
    this.time += dt
    for (const { instance, context } of this.running) {
      context.dt = dt
      context.time = this.time
      instance.step(context)
    }
  }

  get<K extends SignalKey>(key: K): SignalValue<K> {
    return this.values[key]
  }

  get snapshot(): Readonly<SignalValues> {
    return this.values
  }

  /** Holds a signal at a value whatever the simulation says. */
  force(key: SignalKey, value: unknown) {
    const error = fieldError(signals[key], value)
    if (error) throw new Error(`${key}: ${error}`)
    this.forced.set(key, value as AnyValue)
    Object.assign(this.values, { [key]: value })
  }

  release(key?: SignalKey) {
    if (key) this.forced.delete(key)
    else this.forced.clear()
  }

  isForced(key: SignalKey) {
    return this.forced.has(key)
  }

  get forcedKeys(): SignalKey[] {
    return [...this.forced.keys()]
  }

  /** `path` is `<system name>.<input>`. */
  setInput(path: string, value: unknown) {
    const { field, inputs, key } = this.input(path)
    const error = fieldError(field, value)
    if (error) throw new Error(`${path}: ${error}`)
    inputs[key] = value as AnyValue
  }

  getInput(path: string): AnyValue {
    const { inputs, key } = this.input(path)
    return inputs[key]!
  }

  get inputs(): Record<string, AnyValue> {
    return Object.fromEntries(
      this.running.flatMap(({ system, inputs }) => Object.entries(inputs).map(([key, value]) => [`${system.name}.${key}`, value])),
    )
  }

  command(name: string, args: unknown): CommandResult {
    if (!isCommandName(name)) return { ok: false, reason: 'unknownCommand', detail: name }
    const invalid = argumentsError(name, args)
    if (invalid) return { ok: false, reason: 'invalidArguments', detail: invalid }
    if (!commands[name].whileMoving && this.get('drive.speed') > 0) return { ok: false, reason: 'moving' }
    for (const { instance, context } of this.running) {
      const handler = instance.commands?.[name] as CommandHandler<any, any> | undefined
      if (!handler) continue
      const refusal = handler(args as never, context)
      return refusal ? { ok: false, reason: 'unavailable', detail: refusal } : { ok: true }
    }
    return { ok: false, reason: 'unavailable', detail: 'non simulé' }
  }

  private write(key: SignalKey, value: AnyValue) {
    if (this.forced.has(key)) return
    const field: Field = signals[key]
    if (field.kind === 'number') {
      if (!Number.isFinite(value)) throw new Error(`${key} became ${value}`)
      value = Math.min(field.max, Math.max(field.min, value as number))
    }
    Object.assign(this.values, { [key]: value })
  }

  private input(path: string) {
    const dot = path.indexOf('.')
    const running = this.running.find(({ system }) => system.name === path.slice(0, dot))
    const key = path.slice(dot + 1)
    const field = running && Object.hasOwn(running.system.inputs, key) ? running.system.inputs[key] : undefined
    if (!running || !field) throw new Error(`unknown input ${path}`)
    return { field, inputs: running.inputs, key }
  }
}
