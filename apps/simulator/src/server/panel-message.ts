import { isSignalKey } from '@e90/protocol'
import { isBoolean, isFiniteNumber, isOneOf, isOptional, isRoad, isText, shapeError, type Check } from '../headunit/arguments'
import type { HeadUnitAction, PanelMessage } from './control'

const isPositive: Check = value => isFiniteNumber(value) && (value as number) >= 0
const isKey: Check = value => typeof value === 'string' && isSignalKey(value)

type Shapes<Union, Tag extends PropertyKey> = Record<Extract<Union, Record<Tag, string>>[Tag & keyof Union] & string, Readonly<Record<string, Check>>>

const actions: Shapes<HeadUnitAction, 'do'> = {
  power: { on: isBoolean },
  media: { press: isOneOf('play', 'pause', 'next', 'previous', 'stop') },
  phone: { event: isOneOf('connect', 'disconnect', 'ask'), which: isOptional(isOneOf('iphone', 'android', 'basic')) },
  projection: { open: isBoolean },
  satellites: { visible: isBoolean },
  camera: { plugged: isBoolean, frozen: isOptional(isBoolean) },
  moveTo: { longitude: isFiniteNumber, latitude: isFiniteNumber, road: isOptional(isRoad) },
}
const faults = { offline: isBoolean, latencyMs: isPositive, missing: (value: unknown) => Array.isArray(value) && value.every(isKey) }

/** Values of inputs and signals, and arguments of commands, are checked by the engine, which knows them. */
const messages: Shapes<PanelMessage, 'type'> = {
  input: { path: isText },
  force: { key: isKey },
  release: { key: isOptional(isKey) },
  command: { name: isText },
  play: { scenario: isText },
  stop: {},
  reset: {},
  pace: { factor: isPositive },
  link: { faults: value => shapeError(faults, value) === null },
  headUnit: { action: value => tagged(actions, 'do', value) === null },
}

function tagged(shapes: Readonly<Record<string, Readonly<Record<string, Check>>>>, tag: string, value: unknown) {
  const name = (value as Record<string, unknown> | null)?.[tag]
  if (typeof name !== 'string' || !Object.hasOwn(shapes, name)) return `unknown ${tag}`
  const error = shapeError(shapes[name]!, value)
  return error && `${name}: ${error}`
}

/** A bad message must be refused at the door: once inside, it would stop the car. */
export function readPanelMessage(value: unknown): PanelMessage {
  const error = tagged(messages, 'type', value)
  if (error) throw new Error(error)
  return value as PanelMessage
}
