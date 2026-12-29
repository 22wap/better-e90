import { reactive, watch } from 'vue'
import type { Place } from '../navigation/types'
import type { AppName } from '../stage/stage'

export type ButtonAction = AppName | 'home' | 'playPause' | 'nextTrack' | 'previousTrack' | 'screenOff' | 'none'

export type Preferences = {
  /** Let the screen move between car and map by itself. */
  automaticStage: boolean
  /** Show the starting animation. */
  startAnimation: boolean
  mapOrientation: 'heading' | 'north'
  mapTilt: boolean
  avoidTolls: boolean
  avoidMotorways: boolean
  home: Place | null
  work: Place | null
  recentPlaces: Place[]
  /** Body colour of the 3D car, as a CSS colour. */
  carColour: string
  notifyOpenings: boolean
  notifyAlerts: boolean
  /** Console buttons 1, 2, 3, 4 and 6: the fifth is the car's own stop-start button. */
  consoleButtons: Record<1 | 2 | 3 | 4 | 6, ButtonAction>
}

export const defaultPreferences = (): Preferences => ({
  automaticStage: true,
  startAnimation: true,
  mapOrientation: 'heading',
  mapTilt: true,
  avoidTolls: false,
  avoidMotorways: false,
  home: null,
  work: null,
  recentPlaces: [],
  carColour: '#2b2e33',
  notifyOpenings: true,
  notifyAlerts: true,
  consoleButtons: { 1: 'home', 2: 'map', 3: 'media', 4: 'data', 6: 'playPause' },
})

const STORAGE_KEY = 'e90.preferences'

/** Settings added after a version was saved take their default. */
const load = (): Preferences => ({ ...defaultPreferences(), ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Preferences>) })

let preferences: Preferences | undefined

/** One object for the whole screen, saved as it changes. */
export function usePreferences(): Preferences {
  if (!preferences) {
    preferences = reactive(load())
    watch(preferences, next => localStorage.setItem(STORAGE_KEY, JSON.stringify(next)))
  }
  return preferences
}
