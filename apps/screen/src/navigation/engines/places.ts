import { metresBetween } from '../geometry'
import type { Place, PlaceFinder, Point } from '../types'
import { geoplateforme } from './geoplateforme'
import { onboard } from './onboard'
import { isInArea } from './onboard/format'
import { plain } from './onboard/text'

const KEPT = 8
const SAME_PLACE_METRES = 150
/** Nobody waits longer for what only completes the answer. */
const PATIENCE_MS = 1200
/** The address book answers at each letter, the network only once typing pauses. */
const TYPING_PAUSE_MS = 250
/** A connection that fails is left alone for a while. */
const REST_MS = 60_000

let resting = 0
const isOnline = () => navigator.onLine && Date.now() > resting

const pause = (signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, TYPING_PAUSE_MS)
    signal.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), { once: true })
  })

/** null when the network does not answer in time. */
async function complete<Answer>(ask: (signal: AbortSignal) => Promise<Answer>, signal: AbortSignal) {
  if (!isOnline()) return null
  try {
    return await ask(AbortSignal.any([signal, AbortSignal.timeout(PATIENCE_MS)]))
  } catch {
    signal.throwIfAborted()
    resting = Date.now() + REST_MS
    return null
  }
}

const isSame = (a: Place, b: Place) =>
  a.name.toLowerCase() === b.name.toLowerCase() && metresBetween([a.longitude, a.latitude], [b.longitude, b.latitude]) < SAME_PLACE_METRES

/** What bears exactly the name asked for comes first: `marseille` is the town before any `hôtel de Marseille`. */
function merge(text: string, first: Place[], then: Place[]) {
  const all = [...first, ...then.filter(place => !first.some(other => isSame(place, other)))]
  const isExact = ({ name }: Place) => plain(name) === plain(text.trim())
  return [...all.filter(isExact), ...all.filter(place => !isExact(place))].slice(0, KEPT)
}

/** The address book on board. The network only completes it: a place out of the area, or one the book is not sure of. */
export const places: PlaceFinder = {
  async find(text: string, near: Point | null, signal: AbortSignal) {
    const book = await onboard.find(text, near, signal).catch(() => null)
    signal.throwIfAborted()
    if (!book) return geoplateforme.find(text, near, signal)
    if ((book.sure && (!near || isInArea(near))) || !isOnline()) return book.places
    await pause(signal)
    const online = await complete(limited => geoplateforme.find(text, near, limited), signal)
    return merge(text, online ?? [], book.places)
  },

  async describe(point: Point, signal: AbortSignal) {
    const known = await onboard.describe(point, signal).catch(() => null)
    signal.throwIfAborted()
    const [longitude, latitude] = point
    return (
      known ??
      (await complete(limited => geoplateforme.describe(point, limited), signal)) ?? {
        name: 'Point sur la carte',
        detail: null,
        longitude,
        latitude,
      }
    )
  },
}
