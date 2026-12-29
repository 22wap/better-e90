import type { Place, Point } from '../navigation'
import { metresBetween } from '../navigation/geometry'

const MOST_CHOICES = 3
/** What answers the question as well and stands this close is the same place to a driver: a station and its bus stops. */
const SAME_PLACE_METRES = 400
/** This many times closer than the next one, and within reach: nobody means the other. */
const MUCH_CLOSER = 5
const WITHIN_REACH_METRES = 100_000

const emptyWords = new Set(['le', 'la', 'les', 'l', 'de', 'du', 'des', 'd', 'a', 'au', 'aux', 'en'])
const wordsOf = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(word => word && !emptyWords.has(word))

const pointOf = ({ longitude, latitude }: Place): Point => [longitude, latitude]

/** The place is all that was asked, and nothing else. */
function answers(query: readonly string[], { name, detail }: Place) {
  const own = wordsOf(name)
  const all = new Set([...own, ...wordsOf(detail ?? '')])
  return own.every(word => query.includes(word)) && query.every(word => all.has(word))
}

const apart = (places: readonly Place[]) =>
  places.filter((place, i) => !places.slice(0, i).some(other => metresBetween(pointOf(other), pointOf(place)) < SAME_PLACE_METRES))

export type Found = { place: Place } | { choices: Place[] } | null

/** One place when it is obvious, otherwise the few to choose from. `found` comes best first. */
export function settle(asked: string, found: readonly Place[], here: Point | null): Found {
  const query = wordsOf(asked)
  if (!found.length) return null
  const exact = apart(found.filter(place => answers(query, place)))
  if (exact.length === 1) return { place: exact[0]! }
  if (here && exact.length) {
    const [closest, next] = exact.map(place => ({ place, metres: metresBetween(here, pointOf(place)) })).sort((a, b) => a.metres - b.metres)
    if (closest!.metres < WITHIN_REACH_METRES && closest!.metres * MUCH_CLOSER < next!.metres) return { place: closest!.place }
  }
  return { choices: (exact.length ? exact : found).slice(0, MOST_CHOICES) }
}
