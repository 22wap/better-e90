import type { InjectionKey, Ref } from 'vue'

/** [longitude, latitude], as in GeoJSON. */
export type Point = [number, number]

export type Place = { name: string; detail: string | null; longitude: number; latitude: number }

export type Maneuver =
  | 'depart'
  | 'straight'
  | 'slightLeft'
  | 'left'
  | 'sharpLeft'
  | 'slightRight'
  | 'right'
  | 'sharpRight'
  | 'uTurn'
  | 'keepLeft'
  | 'keepRight'
  | 'merge'
  | 'exit'
  | 'roundabout'
  | 'arrive'

export type Step = {
  maneuver: Maneuver
  /** For a roundabout: 1 is the first exit. */
  exit: number | null
  /** For a roundabout: where one leaves it, in degrees clockwise from straight ahead (-180..180). */
  turn: number | null
  /** Ready to show, in French. */
  instruction: string
  /** Road taken after the manoeuvre. */
  road: string | null
  /** Where in `Route.points` the manoeuvre happens. */
  at: number
  /** Where it is over: the exit of a roundabout, otherwise the same as `at`. */
  end: number
  /** Metres and seconds from this manoeuvre to the next one. */
  distance: number
  duration: number
}

export type Route = {
  points: Point[]
  /** Metres. */
  distance: number
  /** Seconds. */
  duration: number
  steps: Step[]
  /** In the order of the road. Empty when the engine does not tell them. */
  speedLimits: SpeedLimit[]
}

/** In km/h, from `Route.points[at]` to the next entry. null: OpenStreetMap does not know it. */
export type SpeedLimit = { at: number; limit: number | null }

/** Computes a road, on board or online. */
export type RouteEngine = { route(from: Point, heading: number | null, to: Point, options: RouteOptions, signal: AbortSignal): Promise<Route> }
export type RouteOptions = { avoidTolls: boolean; avoidMotorways: boolean }
export type PlaceFinder = {
  find(text: string, near: Point | null, signal: AbortSignal): Promise<Place[]>
  /** What stands at a point, named as well as can be; the coordinates stay those given. */
  describe(point: Point, signal: AbortSignal): Promise<Place>
}

export type Progress = {
  /** Metres and seconds to the destination. */
  distance: number
  duration: number
  arrival: Date
  /** The next manoeuvre and the metres left before it. */
  next: Step
  nextDistance: number
  /** The one right after, when it follows closely. */
  then: Step | null
  /** km/h on the road being driven, as known by OpenStreetMap: road works and variable signs are not there. */
  speedLimit: number | null
}

/**
 * - idle: no destination
 * - computing: looking for the road (also when leaving it: the previous route and progress stay until the new ones)
 * - ready: the road to `previewed` is known, nobody is guided yet
 * - guiding
 * - arrived: a short moment, before going back to idle
 * - failed: no road found or no engine reachable; the destination is kept, and tried again from time to time
 */
export type NavigationStatus = 'idle' | 'computing' | 'ready' | 'guiding' | 'arrived' | 'failed'

export type Navigation = {
  status: Readonly<Ref<NavigationStatus>>
  /** Where one is being guided to. */
  destination: Readonly<Ref<Place | null>>
  /** A place whose road is only being looked at. */
  previewed: Readonly<Ref<Place | null>>
  /** The road to either of them. */
  route: Readonly<Ref<Route | null>>
  progress: Readonly<Ref<Progress | null>>
  preview(place: Place): void
  /** `known`: the road there, when it was just computed with `roadTo`. */
  start(place: Place, known?: Route): void
  retry(): void
  /** Ends the guidance or the preview. */
  stop(): void
  /** The road from here, without showing it nor changing anything. */
  roadTo(place: Place, signal: AbortSignal): Promise<Route>
  find: PlaceFinder['find']
  describe: PlaceFinder['describe']
}

export const navigationKey: InjectionKey<Navigation> = Symbol('navigation')
