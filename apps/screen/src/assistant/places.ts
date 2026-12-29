import type { Place, Point } from '../navigation'
import { metresBetween } from '../navigation/geometry'

const MOST_CHOICES = 3
/** Two entries of the same thing: a station and its forecourt. */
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

export type Found = { place: Place } | { choices: Place[] } | null

/** One place when it is obvious, otherwise the few to choose from. `found` comes best first. */
export function settle(asked: string, found: readonly Place[], here: Point | null): Found {
  const query = wordsOf(asked)
  const distinct = found.filter(
    (place, i) => !found.slice(0, i).some(other => wordsOf(other.name).join() === wordsOf(place.name).join() && metresBetween(pointOf(other), pointOf(place)) < SAME_PLACE_METRES),
  )
  if (!distinct.length) return null
  const exact = distinct.filter(place => answers(query, place))
  if (exact.length === 1) return { place: exact[0]! }
  if (here && exact.length) {
    const [closest, next] = exact.map(place => ({ place, metres: metresBetween(here, pointOf(place)) })).sort((a, b) => a.metres - b.metres)
    if (closest!.metres < WITHIN_REACH_METRES && closest!.metres * MUCH_CLOSER < next!.metres) return { place: closest!.place }
  }
  return { choices: (exact.length ? exact : distinct).slice(0, MOST_CHOICES) }
}
