import type { Position } from '@e90/protocol'
import type { Car } from './head-unit'
import loop from './loop.json'
import { bearing, moved, Track, type Point } from './track'

/** Metres under which a new road is joined where the car is rather than at its start. */
const JOIN_WITHIN = 150
/** Metres looked ahead to turn like a car rather than like a line, and metres needed to finish turning. */
const LOOK_AHEAD = 9
const TURN_OVER = 6
/** Metres to drive before the direction can be told. */
const HEADING_AFTER = 5
/** Metres of error of the satellites, and metres for it to change. */
const NOISE = 1.2
const NOISE_OVER = 150
const BEST_ACCURACY = 3
/** Without satellites, metres of doubt gained per metre driven. */
const DRIFT = 0.04
const WORST_ACCURACY = 250

const home = new Track(loop.points as Point[], true)
const gaussian = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())

/**
 * Where the car is on the map: it slides along a road at its real speed.
 * Without guidance it finishes the road it is on, goes straight to the loop around Paris, and stays on it.
 */
export class Positioning {
  current: Position
  satellites = true
  followingRoute = false
  private track = home
  private along = 0
  private heading: number | null = null
  private driven = 0
  private noise: Point = [0, 0]
  private accuracy = BEST_ACCURACY

  constructor() {
    this.current = this.locate(0)
  }

  step(dt: number, car: Car) {
    const speed = car.get('drive.speed') / 3.6
    const metres = this.advance(car.get('drive.direction') === 'backward' ? -speed * dt : speed * dt)
    if (metres > 0) {
      this.turn(metres)
      this.blur(metres)
    }
    const shown = metres > 0 ? speed : 0
    if (metres > 0 || shown !== this.current.speed) this.current = this.locate(shown)
  }

  /** null: guidance is over. */
  followRoute(points: Point[] | null) {
    this.followingRoute = points !== null
    if (!points) return
    const here = this.track.at(this.along)
    this.track = new Track(points)
    const { along, distance } = this.track.nearest(here, JOIN_WITHIN)
    this.along = distance < JOIN_WITHIN ? along : 0
    this.current = this.locate(this.current.speed)
  }

  moveTo(point: Point, road = [point]) {
    this.followingRoute = false
    this.track = new Track(road)
    this.along = 0
    this.driven = 0
    this.heading = this.track.length ? bearing(point, this.track.at(LOOK_AHEAD)) : null
    this.current = this.locate(this.current.speed)
  }

  setSatellites(visible: boolean) {
    this.satellites = visible
    if (visible) this.accuracy = BEST_ACCURACY
    this.current = this.locate(this.current.speed)
  }

  /** Returns the metres really driven: none at the end of a route. */
  private advance(metres: number) {
    if (metres > 0 && !this.track.looped && !this.followingRoute && this.along >= this.track.length) this.leaveRoad()
    const before = this.along
    this.along = this.track.within(before + metres)
    return this.track.looped ? Math.abs(metres) : Math.abs(this.along - before)
  }

  private leaveRoad() {
    const here = this.track.at(this.along)
    const { along, distance } = home.nearest(here)
    const arrived = distance < 1
    this.track = arrived ? home : new Track([here, home.at(along)])
    this.along = arrived ? along : 0
  }

  private turn(metres: number) {
    this.driven += metres
    const here = this.track.at(this.along)
    const ahead = this.track.at(this.along + LOOK_AHEAD)
    // The last metres of a road have nothing ahead: keep the direction.
    if (this.driven < HEADING_AFTER || (here[0] === ahead[0] && here[1] === ahead[1])) return
    const target = bearing(here, ahead)
    this.heading ??= target
    const difference = ((target - this.heading + 540) % 360) - 180
    this.heading = (this.heading + difference * (1 - Math.exp(-metres / TURN_OVER)) + 360) % 360
  }

  private blur(metres: number) {
    if (!this.satellites) {
      this.accuracy = Math.min(WORST_ACCURACY, this.accuracy + metres * DRIFT)
      return
    }
    const kept = Math.exp(-metres / NOISE_OVER)
    const fresh = NOISE * Math.sqrt(1 - kept ** 2)
    this.noise = [this.noise[0] * kept + gaussian() * fresh, this.noise[1] * kept + gaussian() * fresh]
    this.accuracy = BEST_ACCURACY + Math.hypot(...this.noise)
  }

  private locate(speed: number): Position {
    const [longitude, latitude] = moved(this.track.at(this.along), ...this.noise)
    return { longitude, latitude, heading: this.heading, speed, accuracy: this.accuracy, source: this.satellites ? 'satellites' : 'estimated' }
  }
}
