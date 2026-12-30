import type { CommandResult } from './commands'

/**
 * What the head unit itself offers, as opposed to the car: position, sound, phone, networks, its own display.
 * The simulator plays it today, an Android bridge will tomorrow. A topic at null is not available right now.
 */
export type DeviceState = {
  position: Position | null
  media: Media | null
  bluetooth: Bluetooth | null
  projection: Projection | null
  wifi: Wifi | null
  display: Display | null
  system: System | null
  rearCamera: RearCamera | null
}
export type DeviceTopic = keyof DeviceState

/** Five times a second at most while it changes. Not worth more than 7 decimals of a degree: a centimetre. */
export type Position = {
  longitude: number
  latitude: number
  /** Degrees clockwise from north, null when it cannot be told (standstill since the start). */
  heading: number | null
  /** m/s */
  speed: number
  /** Metres. */
  accuracy: number
  /** `estimated`: no satellites (tunnel), carried on from the last fix. */
  source: 'satellites' | 'estimated'
}

export type Media = {
  source: { kind: 'bluetooth' | 'app'; name: string }
  title: string
  artist: string | null
  album: string | null
  /** An address an <img> can show. */
  cover: string | null
  /** Seconds, null for a live stream. */
  duration: number | null
  /** Seconds at the time of the message. While playing, the screen counts on by itself. */
  elapsed: number
  playing: boolean
}

export type Bluetooth = {
  enabled: boolean
  /** Other devices can see and pair with the head unit. */
  visible: boolean
  searching: boolean
  /** Already paired. */
  devices: { id: string; name: string; kind: 'phone' | 'audio' | 'other'; connected: boolean; battery: number | null }[]
  /** Seen while searching, not paired yet. */
  found: { id: string; name: string }[]
  /** Code to compare on both sides while a pairing is going on. */
  pairing: { id: string; name: string; code: string } | null
}

/** The phone's own screen, drawn over everything by an app of the head unit. */
export type Projection = {
  /** What the connected phone can do, null when it can do neither. */
  available: 'carplay' | 'androidAuto' | null
  open: boolean
}

export type Wifi = {
  enabled: boolean
  searching: boolean
  /** `strength`: 0..100 */
  networks: { name: string; strength: number; secured: boolean; known: boolean; connected: boolean }[]
}

export type Display = { on: boolean; /** 0..100 */ brightness: number }

export type System = { model: string; android: string; /** GB */ storageFree: number; storageTotal: number }

/**
 * A reversing camera that a page can show, null without one. One wired to the head unit itself is not told here: on such units the picture
 * goes straight to the display when the reverse gear comes in, over everything, and no app sees it.
 */
export type RearCamera =
  /** A picture that never ends (MJPEG), for an <img>. The address may be relative to the one of the head unit. */
  | { kind: 'stream'; address: string }
  /** One the browser opens by itself (USB), by its name. */
  | { kind: 'input'; name: string }

/** What the screen may ask the head unit. */
export type DeviceCommands = {
  'media.play': Record<string, never>
  'media.pause': Record<string, never>
  'media.next': Record<string, never>
  'media.previous': Record<string, never>
  'media.seek': { elapsed: number }
  'bluetooth.setEnabled': { enabled: boolean }
  'bluetooth.setVisible': { visible: boolean }
  'bluetooth.search': Record<string, never>
  'bluetooth.pair': { id: string }
  'bluetooth.answerPairing': { accept: boolean }
  'bluetooth.connect': { id: string }
  'bluetooth.disconnect': { id: string }
  'bluetooth.forget': { id: string }
  'projection.open': Record<string, never>
  'projection.close': Record<string, never>
  'wifi.setEnabled': { enabled: boolean }
  'wifi.search': Record<string, never>
  'wifi.connect': { name: string; password?: string }
  'wifi.forget': { name: string }
  'display.setBrightness': { brightness: number }
  'display.turn': { on: boolean }
  /** The road being followed, so that positions stay on it without satellites. null when guidance ends. [longitude, latitude] */
  'position.followRoute': { points: [number, number][] | null }
}
export type DeviceCommandName = keyof DeviceCommands

/** Head unit to screen, on `/device`. Same framing as the car. */
export type DeviceMessage =
  | { type: 'hello'; version: number; name: string; software: string }
  /** Whole topics, only those that changed. The first one after `hello` holds them all. */
  | { type: 'state'; state: Partial<DeviceState> }
  | { type: 'result'; id: number; result: CommandResult }
