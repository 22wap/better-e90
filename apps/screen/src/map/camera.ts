import type { Point } from '../navigation/types'
import { ease } from '../stage/layouts'
import { fromWorld, toWorld } from './route-line'
import { turnBetween } from './tracker'

export type Camera = {
  longitude: number
  latitude: number
  zoom: number
  bearing: number
  pitch: number
  /** Where that place stands on the screen (px). */
  focusX: number
  focusY: number
}

const WIDTH = 1920
const TILE = 512

/** Zoom by speed: [km/h, zoom]. Flat in town, so that the map does not breathe at each red light. */
const ZOOM_BY_SPEED: [number, number][] = [
  [55, 16.4],
  [90, 15.4],
  [130, 14.5],
]
/** Closest zoom when a manoeuvre comes, and the width it should fill between the car and the horizon (px). Just under 17, where every tile is cut again. */
const MANEUVER_ZOOM = 16.99
const MANEUVER_REACH = 900
/** Metres per pixel at zoom 0, around Paris. */
const METRES_PER_PIXEL = 51_500
/** The zoom follows by steps at least this big: always the same scale rather than one that never settles. */
const ZOOM_STEP = 0.3

export function drivingZoom(speed: number, nextDistance: number | null) {
  const after = ZOOM_BY_SPEED.findIndex(([limit]) => speed < limit)
  let zoom = ZOOM_BY_SPEED[Math.max(0, after)]![1]
  if (after < 0) zoom = ZOOM_BY_SPEED.at(-1)![1]
  if (after > 0) {
    const [[slow, near], [fast, far]] = [ZOOM_BY_SPEED[after - 1]!, ZOOM_BY_SPEED[after]!]
    zoom = near + ((far - near) * (speed - slow)) / (fast - slow)
  }
  if (nextDistance === null) return zoom
  return Math.max(zoom, Math.min(MANEUVER_ZOOM, Math.log2((METRES_PER_PIXEL * MANEUVER_REACH) / Math.max(1, nextDistance))))
}

/** Keeps the previous zoom while the new one is close enough. */
export function steadyZoom(previous: number | null, next: number) {
  return previous === null || Math.abs(next - previous) > ZOOM_STEP ? next : previous
}

/** The view from above that holds all these points in a frame of the screen (px). */
export function fit(points: Point[], frame: { left: number; right: number; top: number; bottom: number }, closest: number): Camera {
  let [west, north, east, south] = [1, 1, 0, 0]
  for (const point of points) {
    const [x, y] = toWorld(point)
    west = Math.min(west, x)
    east = Math.max(east, x)
    north = Math.min(north, y)
    south = Math.max(south, y)
  }
  const scale = Math.min((frame.right - frame.left) / (east - west), (frame.bottom - frame.top) / (south - north))
  const [longitude, latitude] = fromWorld([(west + east) / 2, (north + south) / 2])
  return {
    longitude,
    latitude,
    zoom: Math.min(closest, Math.log2(scale / TILE)),
    bearing: 0,
    pitch: 0,
    focusX: (frame.left + frame.right) / 2,
    focusY: (frame.top + frame.bottom) / 2,
  }
}

/** Pixels something moves by on the screen, at worst, between two views. */
export function shift(from: Camera, to: Camera) {
  const [x1, y1] = toWorld([from.longitude, from.latitude])
  const [x2, y2] = toWorld([to.longitude, to.latitude])
  const turned = (Math.abs(turnBetween(from.bearing, to.bearing)) + Math.abs(to.pitch - from.pitch)) * (Math.PI / 180)
  return (
    Math.hypot(x2 - x1, y2 - y1) * TILE * 2 ** to.zoom +
    (turned + Math.abs(to.zoom - from.zoom) * Math.LN2) * (WIDTH / 2) +
    Math.hypot(to.focusX - from.focusX, to.focusY - from.focusY)
  )
}

const between = (from: number, to: number, share: number) => from + (to - from) * share

/** From one view to another. What was at the centre of either never runs across the screen, however far apart they are. */
export function mixCameras(from: Camera, to: Camera, share: number): Camera {
  const zoom = between(from.zoom, to.zoom, share)
  const left = to.zoom > from.zoom ? (1 - share) * 2 ** (from.zoom - zoom) : 1 - share * 2 ** (to.zoom - zoom)
  return {
    longitude: between(to.longitude, from.longitude, left),
    latitude: between(to.latitude, from.latitude, left),
    zoom,
    bearing: from.bearing + turnBetween(from.bearing, to.bearing) * share,
    pitch: between(from.pitch, to.pitch, share),
    focusX: between(from.focusX, to.focusX, share),
    focusY: between(from.focusY, to.focusY, share),
  }
}

/** Goes to a value that may move, starting and stopping gently. */
function createSpring(seconds: number) {
  const stiffness = 2 / seconds
  let speed = 0
  return {
    reset: () => void (speed = 0),
    /** What remains to be covered after `dt` seconds. */
    step(gap: number, dt: number) {
      const x = stiffness * dt
      const decay = 1 / (1 + x + 0.48 * x ** 2 + 0.235 * x ** 3)
      const push = (speed + stiffness * gap) * dt
      speed = (speed - stiffness * push) * decay
      return (gap + push) * decay
    },
    get still() {
      return Math.abs(speed) < 0.001
    },
  }
}

/** Seconds to glide to another view, or just to catch up with a car that went on under a resting finger. */
const GLIDE = 0.9
const CATCH_UP = 0.3
const CLOSE_BY = 40
const NEAR = { zoom: 0.002, degrees: 0.05 }

/** Moves the view towards where it should be, which itself moves with the car. */
export function createCameraMan() {
  const springs = { zoom: createSpring(0.8), bearing: createSpring(0.35), pitch: createSpring(0.4) }
  /** Zoom, bearing and pitch as they follow, before any glide. */
  let current: Pick<Camera, 'zoom' | 'bearing' | 'pitch'> | null = null
  /** `lasts`: known at the first step only, as it depends on how far the target is. */
  let glide: { from: Camera; elapsed: number; lasts: number | null } | null = null
  let settled = false

  return {
    /** Straight to the next target. */
    cut() {
      current = null
      glide = null
    },
    /** Leaves from this view, whatever the target is. */
    glideFrom(from: Camera) {
      current = null
      glide = { from, elapsed: 0, lasts: null }
    },
    step(target: Camera, dt: number): Camera {
      if (!current) {
        current = { zoom: target.zoom, bearing: target.bearing, pitch: target.pitch }
        Object.values(springs).forEach(spring => spring.reset())
      }
      const gaps = {
        zoom: springs.zoom.step(current.zoom - target.zoom, dt),
        bearing: springs.bearing.step(turnBetween(target.bearing, current.bearing), dt),
        pitch: springs.pitch.step(current.pitch - target.pitch, dt),
      }
      const near = Math.abs(gaps.zoom) < NEAR.zoom && Math.abs(gaps.bearing) < NEAR.degrees && Math.abs(gaps.pitch) < NEAR.degrees
      settled = near && Object.values(springs).every(spring => spring.still)
      if (settled) current = { zoom: target.zoom, bearing: target.bearing, pitch: target.pitch }
      else {
        const bearing = (target.bearing + gaps.bearing + 360) % 360
        current = { zoom: target.zoom + gaps.zoom, bearing, pitch: target.pitch + gaps.pitch }
      }

      const following = { ...target, ...current }
      if (!glide) return following
      glide.elapsed += dt
      glide.lasts ??= shift(glide.from, following) < CLOSE_BY ? CATCH_UP : GLIDE
      if (glide.elapsed >= glide.lasts) {
        glide = null
        return following
      }
      return mixCameras(glide.from, following, ease(glide.elapsed / glide.lasts))
    },
    get settled() {
      return settled && !glide
    },
  }
}
