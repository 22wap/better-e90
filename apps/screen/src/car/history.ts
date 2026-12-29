export const HISTORY_SECONDS = 600

/**
 * What one number did over the last ten minutes, in memory fixed at creation.
 * The car only sends changes: between two samples the value held, then moved during the last `ramp` seconds.
 * Samples are reached by a number that keeps growing, from `first` to `end` excluded. NaN: unknown.
 */
export class History {
  readonly ramp: number
  end = 0
  lowest = NaN
  highest = NaN
  private readonly times: Float64Array
  private readonly values: Float32Array

  /** `hz`: highest rate of the signal. */
  constructor(hz: number, seconds = HISTORY_SECONDS) {
    const capacity = Math.ceil(seconds * hz * 1.1) + 1
    this.times = new Float64Array(capacity)
    this.values = new Float32Array(capacity)
    this.ramp = Math.min(1.5, 1.5 / hz)
  }

  get first() {
    return Math.max(0, this.end - this.times.length)
  }

  time(index: number) {
    return this.times[index % this.times.length]!
  }

  value(index: number) {
    return this.values[index % this.values.length]!
  }

  push(time: number, value: number | null) {
    const slot = this.end++ % this.times.length
    this.times[slot] = time
    this.values[slot] = value ?? NaN
    if (value === null) return
    if (!(this.lowest <= value)) this.lowest = value
    if (!(this.highest >= value)) this.highest = value
  }

  /** The last sample taken at or before `time`, `first - 1` when there is none. */
  indexAt(time: number) {
    let low = this.first
    let high = this.end
    while (low < high) {
      const middle = (low + high) >> 1
      if (this.time(middle) <= time) low = middle + 1
      else high = middle
    }
    return low - 1
  }

  at(time: number) {
    const index = this.indexAt(time)
    if (index < this.first) return NaN
    const value = this.value(index)
    if (index + 1 === this.end) return value
    const next = this.value(index + 1)
    const until = this.time(index + 1)
    const since = Math.max(this.time(index), until - this.ramp)
    return time <= since || Number.isNaN(next) ? value : value + ((next - value) * (time - since)) / (until - since)
  }

  /** Lowest and highest since `time`, null when nothing was known. */
  extent(time: number): { low: number; high: number } | null {
    let low = Infinity
    let high = -Infinity
    for (let index = Math.max(this.first, this.indexAt(time)); index < this.end; index++) {
      const value = this.value(index)
      if (value < low) low = value
      if (value > high) high = value
    }
    return low <= high ? { low, high } : null
  }

  forgetPeaks() {
    this.lowest = this.highest = this.end > this.first ? this.value(this.end - 1) : NaN
  }
}
