import type { History } from '../../../car'
import { shareOf, type Scale } from '../scale'

/** The first is the main one; the others stand apart from it for every eye. Amber is left to what is happening now. */
export const seriesColours = ['#f2efe9', '#5fb0e6', '#8fce9b', '#d3a6e8'] as const
export const LIVE_COLOUR = '#ff7e00'

export type Series = { history: History; colour: string; filled: boolean }
/** A band of the drawing with its own axis. Pixels. */
export type Lane = { top: number; height: number; scale: Scale; series: readonly Series[] }

const LINE = 3
const DOT = 5
/** Room for the dot, right of now. */
export const EDGE = DOT + 1
const FILL_OPACITY = 0.07

/**
 * Curves that slide to the left. What is already drawn is moved, and only the newest columns are painted:
 * cheap at any length, and nothing at all when the picture would be the same.
 */
export class CurvePainter {
  private readonly context: CanvasRenderingContext2D
  private readonly density = devicePixelRatio
  private readonly width: number
  /** Where now is. */
  private readonly now: number
  /** Device columns per second. */
  private readonly speed: number
  /** The column of now, counted from the start of the clock. */
  private column = 0

  constructor(
    private readonly canvas: HTMLCanvasElement,
    size: { width: number; height: number },
    private readonly seconds: number,
  ) {
    this.width = canvas.width = Math.round(size.width * this.density)
    canvas.height = Math.round(size.height * this.density)
    this.now = Math.round((size.width - EDGE) * this.density)
    this.speed = this.now / seconds
    this.context = canvas.getContext('2d')!
  }

  /** `end`: the time shown as now. Returns whether something was painted. */
  slide(lanes: readonly Lane[], end: number) {
    const column = Math.floor(end * this.speed)
    const shift = column - this.column
    if (shift === 0) return false
    const series = lanes.flatMap(lane => lane.series)
    // Everything on screen is flat or unknown: moving it changes nothing.
    if (series.every(({ history }) => history.end === history.first || history.time(history.end - 1) < end - this.seconds - history.ramp)) return false
    if (shift >= this.width) return this.repaint(lanes, end)

    this.column = column
    const { context, canvas } = this
    context.globalCompositeOperation = 'copy'
    context.imageSmoothingEnabled = false
    context.drawImage(canvas, -shift, 0)
    context.globalCompositeOperation = 'source-over'
    // The end of the last curve was a guess, waiting for the next sample.
    const guess = Math.max(...series.map(({ history }) => history.ramp)) * this.speed + (DOT + LINE) * this.density
    this.paint(lanes, Math.max(0, Math.floor(this.now - shift - guess)))
    return true
  }

  repaint(lanes: readonly Lane[], end: number) {
    this.column = Math.floor(end * this.speed)
    this.paint(lanes, 0)
    return true
  }

  /** From the column `from` to the right edge. The clip falls between two pixels, so the seam cannot be seen. */
  private paint(lanes: readonly Lane[], from: number) {
    const { context, canvas } = this
    context.save()
    context.beginPath()
    context.rect(from, 0, this.width - from, canvas.height)
    context.clip()
    context.clearRect(from, 0, this.width - from, canvas.height)
    context.lineWidth = LINE * this.density
    context.lineJoin = 'round'
    for (const lane of lanes) for (const series of lane.series.toReversed()) this.trace(lane, series, from)
    context.restore()
  }

  private trace({ top, height, scale }: Lane, { history, colour, filled }: Series, from: number) {
    const { context, density } = this
    const x = (time: number) => time * this.speed - this.column + this.now
    const y = (value: number) => (top + height * (1 - shareOf(value, scale))) * density
    const base = y(0)
    const line = new Path2D()
    const area = new Path2D()
    const margin = LINE * density * 2
    let start = 0
    let last = NaN

    const move = (to: number, value: number) => {
      line.lineTo(to, y(value))
      area.lineTo(to, y(value))
    }
    const finish = (at: number) => {
      if (Number.isNaN(last)) return
      move(at, last)
      area.lineTo(at, base)
      area.lineTo(start, base)
      area.closePath()
    }

    const first = Math.max(history.first, history.indexAt((from - margin - this.now + this.column) / this.speed))
    for (let index = first; index < history.end; index++) {
      const time = history.time(index)
      const value = history.value(index)
      if (Number.isNaN(value)) finish(x(time))
      else if (Number.isNaN(last)) {
        start = x(time)
        line.moveTo(start, y(value))
        area.moveTo(start, y(value))
      } else {
        // Nothing was sent because nothing moved, until shortly before this sample.
        if (time - history.time(index - 1) > history.ramp) move(x(time - history.ramp), last)
        move(x(time), value)
      }
      last = value
    }
    finish(this.now)

    if (filled) {
      context.globalAlpha = FILL_OPACITY
      context.fillStyle = colour
      context.fill(area)
      context.globalAlpha = 1
    }
    context.strokeStyle = colour
    context.stroke(line)
    if (Number.isNaN(last)) return
    context.fillStyle = LIVE_COLOUR
    context.beginPath()
    context.arc(this.now, y(last), DOT * density, 0, 7)
    context.fill()
  }
}
