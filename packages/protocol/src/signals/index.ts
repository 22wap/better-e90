import type { FieldValue } from '../fields'
import { alerts } from './alerts'
import { body } from './body'
import { climate } from './climate'
import { controls } from './controls'
import { drive } from './drive'
import { engine } from './engine'
import { environment } from './environment'
import { lights } from './lights'
import { parking } from './parking'
import { power } from './power'
import { trip } from './trip'

export { NOTHING_NEAR } from './parking'

/** Every value the car API can give, by key. */
export const signals = { ...power, ...drive, ...engine, ...body, ...lights, ...climate, ...environment, ...trip, ...alerts, ...controls, ...parking }

export type SignalKey = keyof typeof signals
export type SignalValue<K extends SignalKey> = FieldValue<(typeof signals)[K]>
export type SignalValues = { [K in SignalKey]: SignalValue<K> }
/** What a client receives: null means the car is not giving this value right now. */
export type SignalPatch = { [K in SignalKey]?: SignalValue<K> | null }

export const signalKeys = Object.keys(signals) as SignalKey[]
export const isSignalKey = (key: string): key is SignalKey => Object.hasOwn(signals, key)
