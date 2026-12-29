/** Seconds from a standstill. */
export type SprintTimes = { to50: number; to100: number }

const STILL = 0.5
/** A driver who lifts the foot is not sprinting any more; a gear change costs less than this. */
const LIFTED = 5
const TOO_LONG = 60
/** A start is dated at most this long before the first sign of movement: the car only sends changes. */
const RAMP = 0.1

/** Times every start by itself, from the speed. Feed it all the samples, in order. */
export class Sprint {
  phase: 'idle' | 'ready' | 'running' = 'idle'
  startedAt = 0
  last: SprintTimes | null = null
  private to50 = 0
  private top = 0
  private before = { time: 0, speed: 0 }

  /** Seconds, km/h. NaN: speed unknown. */
  push(time: number, speed: number) {
    const { before } = this
    if (Number.isNaN(speed)) this.phase = 'idle'
    else if (speed <= STILL) this.phase = 'ready'
    else if (this.phase === 'ready') {
      this.phase = 'running'
      this.startedAt = Math.max(before.time, time - RAMP)
      this.top = this.to50 = 0
    }
    if (this.phase === 'running') {
      this.top = Math.max(this.top, speed)
      if (speed < this.top - LIFTED || time - this.startedAt > TOO_LONG) this.phase = 'idle'
      const passed = (mark: number) => before.speed < mark && speed >= mark
      const reachedAt = (mark: number) => before.time + ((time - before.time) * (mark - before.speed)) / (speed - before.speed) - this.startedAt
      if (passed(50)) this.to50 = reachedAt(50)
      if (passed(100)) {
        this.last = { to50: this.to50, to100: reachedAt(100) }
        this.phase = 'idle'
      }
    }
    this.before = { time, speed: Number.isNaN(speed) ? 0 : speed }
  }
}
