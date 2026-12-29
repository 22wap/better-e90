import { watch } from 'vue'
import { useClock } from '../car'
import { useDevice, usePosition } from '../device'
import { usePreferences } from '../preferences/preferences'
import { placeFinder, routeEngine } from './engines'
import { createGuidance, samePlace, type Trip } from './guidance'
import type { Navigation, Place } from './types'

const STORAGE_KEY = 'e90.trip'
const RECENT_PLACES = 8

/** Must be called inside an app that provides the car and the device. */
export function createNavigation(): Navigation {
  const { position, followRoute } = usePosition()
  const { status } = useDevice()
  const { now: carTime } = useClock()
  const preferences = usePreferences()

  function remember(place: Place) {
    if ([preferences.home, preferences.work].some(known => known && samePlace(known, place))) return
    preferences.recentPlaces = [place, ...preferences.recentPlaces.filter(other => !samePlace(other, place))].slice(0, RECENT_PLACES)
  }

  const { navigation, announce } = createGuidance({
    engine: routeEngine,
    finder: placeFinder,
    position,
    options: () => ({ avoidTolls: preferences.avoidTolls, avoidMotorways: preferences.avoidMotorways }),
    followRoute: points => void followRoute({ points }),
    trip: {
      load: () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Trip | null,
      save: trip => (trip ? localStorage.setItem(STORAGE_KEY, JSON.stringify(trip)) : localStorage.removeItem(STORAGE_KEY)),
    },
    started: remember,
    now: Date.now,
    clock: () => carTime.value ?? new Date(),
  })

  watch(status, next => next === 'online' && announce())
  return navigation
}
