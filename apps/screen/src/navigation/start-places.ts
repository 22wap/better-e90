import { metresApart, NEAR, type Spot } from './trip-proposal'

/** A place the car was started from: is it home, or work? Rounded to a hundred metres or so. */
export type StartPlace = Spot & {
  /** Different days, since the last time the question was asked. */
  days: number
  lastDay: string
  /** The driver said no: never ask there again. */
  refused: boolean
}

const DAYS_BEFORE_ASKING = 3
const KEPT = 8

const rounded = (degrees: number) => Math.round(degrees * 1000) / 1000
export const isNear = (a: Spot, b: Spot) => metresApart(a, b) < NEAR

/** `ask`: seen often enough to ask what this place is. Without an answer, as many days pass before the next time. */
export function countStart(places: StartPlace[], here: Spot, day: string): { places: StartPlace[]; ask: boolean } {
  const known = places.find(place => isNear(place, here))
  const { longitude, latitude, refused } = known ?? { longitude: rounded(here.longitude), latitude: rounded(here.latitude), refused: false }
  const days = (known?.days ?? 0) + (known?.lastDay === day ? 0 : 1)
  const ask = !refused && days >= DAYS_BEFORE_ASKING
  const next = [{ longitude, latitude, days: ask ? 0 : days, lastDay: day, refused }, ...places.filter(place => place !== known)]
  // The one left for the longest time goes, but a refusal stays.
  if (next.length > KEPT) next.splice(next.findLastIndex(place => !place.refused), 1)
  return { places: next, ask }
}

export const refuseStart = (places: StartPlace[], here: Spot) =>
  places.map(place => (isNear(place, here) ? { ...place, refused: true } : place))
