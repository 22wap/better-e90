import type { DeviceCommandName, DeviceCommands } from '@e90/protocol'

export type Check = (value: unknown) => boolean
type Shape = Readonly<Record<string, Check>>

export const isFiniteNumber: Check = value => Number.isFinite(value)
export const isBoolean: Check = value => typeof value === 'boolean'
export const isText: Check = value => typeof value === 'string'
export const isOneOf = (...choices: readonly unknown[]): Check => value => choices.includes(value)
export const isOptional = (check: Check): Check => value => value === undefined || check(value)
const isPoint: Check = value => Array.isArray(value) && value.length === 2 && value.every(isFiniteNumber)
/** Nobody can drive on a road without a single point. */
export const isRoad: Check = value => Array.isArray(value) && value.length > 0 && value.every(isPoint)

/** Returns why `value` does not have this shape, or null when it does. */
export function shapeError(shape: Shape, value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return 'expected an object'
  const wrong = Object.keys(shape).find(key => !shape[key]!((value as Record<string, unknown>)[key]))
  return wrong ? `unexpected ${wrong}` : null
}

const shapes: { [N in DeviceCommandName]: { [K in keyof DeviceCommands[N]]-?: Check } } = {
  'media.play': {},
  'media.pause': {},
  'media.next': {},
  'media.previous': {},
  'media.seek': { elapsed: isFiniteNumber },
  'bluetooth.setEnabled': { enabled: isBoolean },
  'bluetooth.setVisible': { visible: isBoolean },
  'bluetooth.search': {},
  'bluetooth.pair': { id: isText },
  'bluetooth.answerPairing': { accept: isBoolean },
  'bluetooth.connect': { id: isText },
  'bluetooth.disconnect': { id: isText },
  'bluetooth.forget': { id: isText },
  'projection.open': {},
  'projection.close': {},
  'wifi.setEnabled': { enabled: isBoolean },
  'wifi.search': {},
  'wifi.connect': { name: isText, password: isOptional(isText) },
  'wifi.forget': { name: isText },
  'display.setBrightness': { brightness: value => isFiniteNumber(value) && (value as number) >= 0 && (value as number) <= 100 },
  'display.turn': { on: isBoolean },
  'position.followRoute': { points: value => value === null || isRoad(value) },
}

export const isDeviceCommand = (name: string): name is DeviceCommandName => Object.hasOwn(shapes, name)
export const deviceArgumentsError = (name: DeviceCommandName, args: unknown) => shapeError(shapes[name], args)
