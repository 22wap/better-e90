/** Numbers that place the car, the map and what lies between them on the 1920x720 screen. Everything that moves is here, so that it moves together. */
export type Layout = {
  /** Where the middle of the car stands (px), and its size (1 = parked). */
  carX: number
  carY: number
  carScale: number
  carOpacity: number
  /** Camera around the car, in radians: 0 is seen from behind, and above the ground. */
  azimuth: number
  elevation: number
  /** The map shows through an ellipse with soft edges: centre and radii (px). */
  mapX: number
  mapY: number
  mapWidth: number
  mapHeight: number
  mapOpacity: number
  /** Where the driver's position sits on the screen when the map follows it (px). */
  focusX: number
  focusY: number
  /** Only used by the starting animation: 1 puts the camera right in front of the car's badge. */
  badge: number
}

/**
 * - showroom: parked. The car, nearly in the middle; the map is only guessed in the corner.
 * - split: stopped on the way. Car on the left, map on the right.
 * - drive: the map alone.
 * - plan: at a standstill, the map and a panel on its left to choose where to go.
 */
export type HomeMode = 'showroom' | 'split' | 'drive' | 'plan'

export const layouts: Record<HomeMode, Layout> = {
  showroom: {
    carX: 980, carY: 345, carScale: 1.24, carOpacity: 1, azimuth: 0.62, elevation: 0.13,
    mapX: 1920, mapY: 0, mapWidth: 820, mapHeight: 560, mapOpacity: 0.55, focusX: 1640, focusY: 190, badge: 0,
  },
  split: {
    carX: 610, carY: 388, carScale: 0.94, carOpacity: 1, azimuth: 0.36, elevation: 0.2,
    mapX: 1920, mapY: 330, mapWidth: 1180, mapHeight: 900, mapOpacity: 1, focusX: 1440, focusY: 420, badge: 0,
  },
  drive: {
    carX: 300, carY: 420, carScale: 0.7, carOpacity: 0, azimuth: 0.1, elevation: 0.4,
    mapX: 1920, mapY: 360, mapWidth: 4200, mapHeight: 2600, mapOpacity: 1, focusX: 1060, focusY: 500, badge: 0,
  },
  plan: {
    carX: 200, carY: 420, carScale: 0.7, carOpacity: 0, azimuth: 0.2, elevation: 0.3,
    mapX: 1920, mapY: 360, mapWidth: 4200, mapHeight: 2600, mapOpacity: 1, focusX: 1310, focusY: 360, badge: 0,
  },
}

/** Parked with somewhere to go: the guidance takes the corner, the map comes down below it to show the way out. */
export const guidedShowroom: Layout = { ...layouts.showroom, mapY: 200, mapWidth: 760, mapHeight: 560, mapOpacity: 0.85, focusX: 1660, focusY: 410 }

/** Share of the ellipse where the map can still be made out, and where the readings cover it beside the car. */
const SEEN = 0.85
const READINGS_TOP = 614

/** Whether a finger there points at the map, when it stands beside the car. */
export function showsMap({ mapX, mapY, mapWidth, mapHeight }: Layout, x: number, y: number) {
  return y < READINGS_TOP && Math.hypot((x - mapX) / mapWidth, (y - mapY) / mapHeight) < SEEN
}

/** Where the starting animation begins: the car alone in the middle, no map. */
export const bootLayout: Layout = { ...layouts.showroom, carX: 960, carY: 360, azimuth: 0, elevation: 0.08, mapOpacity: 0 }

export function mix(from: Layout, to: Layout, progress: number, into: Layout) {
  for (const key of Object.keys(into) as (keyof Layout)[]) into[key] = from[key] + (to[key] - from[key]) * progress
}
