import type { Display } from '@e90/protocol'
import type { Car } from './head-unit'

/** Seconds the display outlives the car. */
const OFF_AFTER = 10

export class Screen {
  current: Display = { on: true, brightness: 80 }
  private awake = false
  /** Seconds left before going off, null when nothing is planned. */
  private countdown: number | null = null

  step(dt: number, car: Car) {
    const awake = car.get('power.awake')
    if (awake !== this.awake) {
      this.awake = awake
      if (awake) this.turn(true)
      else this.countdown = OFF_AFTER
    }
    if (this.countdown === null) return
    this.countdown -= dt
    if (this.countdown <= 0) this.turn(false)
  }

  turn(on: boolean) {
    this.countdown = null
    if (on !== this.current.on) this.current = { ...this.current, on }
  }

  setBrightness(brightness: number) {
    this.current = { ...this.current, brightness }
  }
}
