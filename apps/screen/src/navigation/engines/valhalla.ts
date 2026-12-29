import type { Maneuver, Route, RouteEngine, Step } from '../types'
import { decodePolyline } from './polyline'

/** Public instance of FOSSGIS: one request per real need, and say who asks. */
const ADDRESS = 'https://valhalla1.openstreetmap.de/route'
const TIMEOUT_MS = 15_000
/** Degrees around the heading of the car in which the road may start. */
const HEADING_TOLERANCE = 60

type SignElement = { text: string }
type ValhallaManeuver = {
  type: number
  instruction: string
  street_names?: string[]
  sign?: { exit_number_elements?: SignElement[]; exit_branch_elements?: SignElement[]; exit_toward_elements?: SignElement[] }
  roundabout_exit_count?: number
  bearing_before?: number
  bearing_after?: number
  /** Kilometres and seconds. */
  length: number
  time: number
  begin_shape_index: number
}
export type ValhallaAnswer = { trip: { summary: { length: number; time: number }; legs: [{ shape: string; maneuvers: ValhallaManeuver[] }] } }

/** The road only changes its name. */
const BECOMES = 7
const ROUNDABOUT_EXIT = 27

const maneuvers: Record<number, Maneuver> = {
  1: 'depart', 2: 'depart', 3: 'depart',
  4: 'arrive', 5: 'arrive', 6: 'arrive',
  9: 'slightRight', 10: 'right', 11: 'sharpRight', 12: 'uTurn',
  13: 'uTurn', 14: 'sharpLeft', 15: 'left', 16: 'slightLeft',
  18: 'slightRight', 19: 'slightLeft', 20: 'exit', 21: 'keepLeft', 23: 'keepRight', 24: 'keepLeft',
  25: 'merge', 26: 'roundabout', 37: 'merge', 38: 'merge',
}

/** What the driver can read on the signs, or the name of the road. */
function roadOf({ street_names, sign }: ValhallaManeuver): string | null {
  const texts = (elements: SignElement[] | undefined, count: number) => elements?.slice(0, count).map(({ text }) => text).join(', ')
  const number = texts(sign?.exit_number_elements, 1)
  const parts = [number && `Sortie ${number}`, texts(sign?.exit_branch_elements, 1) ?? street_names?.[0], texts(sign?.exit_toward_elements, 2)]
  return parts.filter(Boolean).join(' · ') || null
}

export function readRoute({ trip }: ValhallaAnswer): Route {
  const leg = trip.legs[0]
  const steps: Step[] = []
  let entered = 0
  for (const maneuver of leg.maneuvers) {
    const last = steps.at(-1)
    const distance = maneuver.length * 1000
    if (last && (maneuver.type === BECOMES || maneuver.type === ROUNDABOUT_EXIT)) {
      last.distance += distance
      last.duration += maneuver.time
      if (maneuver.type === ROUNDABOUT_EXIT) {
        last.end = maneuver.begin_shape_index
        last.turn = ((((maneuver.bearing_after ?? 0) - entered + 180) % 360) + 360) % 360 - 180
        last.road = roadOf(maneuver)
      }
      continue
    }
    entered = maneuver.bearing_before ?? 0
    steps.push({
      maneuver: maneuvers[maneuver.type] ?? 'straight',
      exit: maneuver.roundabout_exit_count ?? null,
      turn: null,
      instruction: maneuver.instruction.replace(/\.$/, ''),
      road: roadOf(maneuver),
      at: maneuver.begin_shape_index,
      end: maneuver.begin_shape_index,
      distance,
      duration: maneuver.time,
    })
  }
  return { points: decodePolyline(leg.shape), distance: trip.summary.length * 1000, duration: trip.summary.time, steps }
}

export const valhalla: RouteEngine = {
  async route([lon, lat], heading, to, { avoidTolls, avoidMotorways }, signal) {
    const start = heading === null ? { lon, lat } : { lon, lat, heading: Math.round(heading) % 360, heading_tolerance: HEADING_TOLERANCE }
    const response = await fetch(ADDRESS, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'e90-cockpit' },
      body: JSON.stringify({
        locations: [start, { lon: to[0], lat: to[1] }],
        costing: 'auto',
        costing_options: { auto: { use_tolls: avoidTolls ? 0 : 1, use_highways: avoidMotorways ? 0 : 1 } },
        language: 'fr-FR',
        units: 'kilometers',
        shape_format: 'polyline6',
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    })
    if (!response.ok) throw new Error(`No route: ${response.status}`)
    return readRoute(await response.json())
  },
}
