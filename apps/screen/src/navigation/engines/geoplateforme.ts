import { metresBetween } from '../geometry'
import type { Place, PlaceFinder, Point } from '../types'

/** Geocoder of the French state: addresses and places of interest. */
const ADDRESS = 'https://data.geopf.fr/geocodage'
const TIMEOUT_MS = 8000
/** The service refuses shorter texts. */
const SHORTEST = 3
/** It ranks over the whole country and hardly looks at the distance: ask for more, then sort again. */
const ASKED = 20
const KEPT = 8
/** Taken off a score of 0..1 at 1000 km. */
const DISTANCE_WEIGHT = 0.3
const TOWN_BONUS = 0.1

type Address = { _type: 'address'; name: string; postcode: string; city: string; type: string; score: number }
type PointOfInterest = { _type: 'poi'; toponym: string; category: string[]; postcode?: string[]; city?: string[]; score: number }
export type GeocoderAnswer = { features: { geometry: { coordinates: Point }; properties: Address | PointOfInterest }[] }

function describe(properties: Address | PointOfInterest): { name: string; detail: string | null } {
  if (properties._type === 'address') return { name: properties.name, detail: `${properties.postcode} ${properties.city}` }
  // Paris, Lyon and Marseille come twice: the town, and the district.
  const city = properties.city?.find(name => !name.includes('Arrondissement'))
  return { name: properties.toponym, detail: [properties.postcode?.[0], city].filter(Boolean).join(' ') || null }
}

/** Towns are already among the addresses, and what has no name of its own only bears its category. */
const useful = (properties: Address | PointOfInterest) =>
  properties._type === 'address' ||
  !properties.category.some(category => category === 'administratif' || category.toLowerCase() === properties.toponym.toLowerCase())

export function readPlaces({ features }: GeocoderAnswer, near: Point | null): Place[] {
  const found = new Map<string, { place: Place; rank: number }>()
  for (const { geometry, properties } of features) {
    if (!useful(properties)) continue
    const [longitude, latitude] = geometry.coordinates
    const place = { ...describe(properties), longitude, latitude }
    const far = near ? Math.log10(1 + metresBetween(near, geometry.coordinates) / 1000) / 3 : 0
    const town = properties._type === 'address' && properties.type === 'municipality' ? TOWN_BONUS : 0
    const rank = properties.score + town - far * DISTANCE_WEIGHT
    const key = `${place.name}|${place.detail}`
    if (rank > (found.get(key)?.rank ?? -Infinity)) found.set(key, { place, rank })
  }
  return [...found.values()]
    .sort((a, b) => b.rank - a.rank)
    .slice(0, KEPT)
    .map(({ place }) => place)
}

export const geoplateforme: PlaceFinder = {
  async find(text, near, signal) {
    const query = text.trim()
    if (query.length < SHORTEST || !/\p{L}/u.test(query)) return []
    const parameters = new URLSearchParams({ q: query, index: 'address,poi', autocomplete: 'true', limit: String(ASKED) })
    if (near) {
      parameters.set('lon', near[0].toFixed(5))
      parameters.set('lat', near[1].toFixed(5))
    }
    const response = await fetch(`${ADDRESS}/search?${parameters}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) })
    // A text it cannot read ("12 r") is an answer: nothing yet.
    if (response.status === 400) return []
    if (!response.ok) throw new Error(`No places: ${response.status}`)
    return readPlaces(await response.json(), near)
  },

  async describe([longitude, latitude], signal) {
    const parameters = new URLSearchParams({ lon: longitude.toFixed(6), lat: latitude.toFixed(6), index: 'address', limit: '1' })
    const response = await fetch(`${ADDRESS}/reverse?${parameters}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) })
    if (!response.ok) throw new Error(`No address: ${response.status}`)
    const nearest = ((await response.json()) as GeocoderAnswer).features[0]?.properties
    return { ...(nearest ? describe(nearest) : { name: 'Point sur la carte', detail: null }), longitude, latitude }
  },
}
