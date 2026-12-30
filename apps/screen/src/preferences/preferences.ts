import { reactive, watch } from 'vue'
import type { StartPlace } from '../navigation/start-places'
import type { Place } from '../navigation/types'
import type { AppName } from '../stage/stage'

export type ButtonAction =
  | {
      do:
        | 'home'
        /** Choose where to go. */
        | 'plan'
        /** The view of what is around the car, at low speed: opens or closes it. */
        | 'parking'
        | 'assistant'
        | 'playPause'
        | 'nextTrack'
        | 'previousTrack'
        | 'nextScreen'
        | 'previousScreen'
        /** CarPlay or Android Auto, when the phone has it. */
        | 'projection'
        | 'screenOff'
        | 'none'
    }
  /** An app, on one of its pages. `view` at null: on the page it was left on. */
  | { do: 'open'; app: AppName; view: string | null }
  | { do: 'goTo'; place: 'home' | 'work' }

/** Console buttons 1, 2, 3, 4 and 6 (the fifth is the car's own stop-start button), and those of the steering wheel. The volume stays with the car. */
export type ButtonName = 'console1' | 'console2' | 'console3' | 'console4' | 'console6' | 'wheelNext' | 'wheelPrevious' | 'wheelPhone' | 'wheelVoice'

export type Preferences = {
  /** Show the starting animation. */
  startAnimation: boolean
  mapOrientation: 'heading' | 'north'
  mapTilt: boolean
  avoidTolls: boolean
  avoidMotorways: boolean
  home: Place | null
  work: Place | null
  recentPlaces: Place[]
  /** Counted only while home or work is missing, never sent anywhere. */
  startPlaces: StartPlace[]
  /** Body colour of the 3D car, as a CSS colour. */
  carColour: string
  /** Registration plate of the 3D car, empty for a blank one. */
  plate: string
  notifyOpenings: boolean
  notifyAlerts: boolean
  buttons: Record<ButtonName, ButtonAction>
  /** Leaving home for work, or the other way round. `start`: without an answer, the trip starts by itself. */
  tripProposal: 'off' | 'ask' | 'start'
  /** `zones`: a stretch of road to be careful on. `exact`: the very place, chosen by the driver under their own responsibility. */
  dangerZones: 'off' | 'zones' | 'exact'
  /** The edge of the screen glows red, softly, when a danger comes near. */
  dangerGlow: boolean
  /** Beeps when something is near the car. To be cut when the car already beeps by itself. */
  parkingBeeps: boolean
  /** 0..100 */
  parkingVolume: number
  /** Also shows the sensors when creeping forward towards something, not only in reverse. */
  parkingAhead: boolean
  /** The address of a Wi-Fi reversing camera, empty to take the one of the head unit. */
  cameraAddress: string
  /** The camera shows what is on the left on the right: its picture has to be turned. */
  cameraFlipped: boolean
  /** Lines on the picture that say where the car goes. */
  cameraGuides: boolean
  /** Where the camera stands and what it sees: cm above the ground, degrees under the horizon, degrees from side to side. */
  cameraPose: { height: number; tilt: number; width: number }
  /** The assistant answers aloud, not only in writing. */
  assistantVoice: boolean
  /** Where the assistant understands: `auto` is online when it can, on board otherwise. */
  assistantEngine: 'auto' | 'onboard' | 'online'
}

export const defaultPreferences = (): Preferences => ({
  startAnimation: true,
  mapOrientation: 'heading',
  mapTilt: true,
  avoidTolls: false,
  avoidMotorways: false,
  home: null,
  work: null,
  recentPlaces: [],
  startPlaces: [],
  carColour: '#2b2e33',
  plate: '',
  notifyOpenings: true,
  notifyAlerts: true,
  buttons: {
    console1: { do: 'home' },
    console2: { do: 'plan' },
    console3: { do: 'open', app: 'media', view: null },
    console4: { do: 'open', app: 'data', view: null },
    console6: { do: 'playPause' },
    wheelNext: { do: 'nextTrack' },
    wheelPrevious: { do: 'previousTrack' },
    wheelPhone: { do: 'projection' },
    wheelVoice: { do: 'assistant' },
  },
  tripProposal: 'ask',
  dangerZones: 'zones',
  dangerGlow: true,
  parkingBeeps: true,
  parkingVolume: 60,
  parkingAhead: true,
  cameraAddress: '',
  cameraFlipped: false,
  cameraGuides: true,
  cameraPose: { height: 90, tilt: 35, width: 120 },
  assistantVoice: true,
  assistantEngine: 'auto',
})

const STORAGE_KEY = 'e90.preferences'

/** Settings and buttons added after a version was saved take their default. */
export function readPreferences(text: string | null): Preferences {
  const defaults = defaultPreferences()
  const saved = JSON.parse(text ?? '{}') as Partial<Preferences>
  return { ...defaults, ...saved, buttons: { ...defaults.buttons, ...saved.buttons } }
}

let preferences: Preferences | undefined

/** One object for the whole screen, saved as it changes. */
export function usePreferences(): Preferences {
  if (!preferences) {
    preferences = reactive(readPreferences(localStorage.getItem(STORAGE_KEY)))
    watch(preferences, next => localStorage.setItem(STORAGE_KEY, JSON.stringify(next)))
  }
  return preferences
}
