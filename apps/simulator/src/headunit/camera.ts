import type { RearCamera } from '@e90/protocol'
import type { Engine } from '../engine/engine'
import type { View } from './camera-picture'

/** Pictures a second: while something moves, and while nothing does. A screen that gets none for a second believes the picture frozen. */
const MOVING_HZ = 15
const STILL_HZ = 6

const PLUGGED: RearCamera = { kind: 'stream', address: '/camera' }
const BOUNDARY = 'frame'
const bytes = new TextEncoder()

type Watcher = ReadableStreamDefaultController<Uint8Array>
type Sight = Pick<Engine, 'get' | 'surroundings'>

const same = (a: View, b: View) =>
  a.pose.x === b.pose.x &&
  a.pose.y === b.pose.y &&
  a.pose.heading === b.pose.heading &&
  a.obstacles === b.obstacles &&
  a.markings === b.markings &&
  a.night === b.night &&
  a.lit === b.lit

/** The reversing camera plugged into the head unit. It draws only while someone watches, away from the engine, which must keep its pace. */
export class Camera {
  current: RearCamera | null = PLUGGED
  /** Still connected, but nothing comes any more: what a bad cable does. */
  frozen = false
  private readonly watchers = new Set<Watcher>()
  private painter: Worker | null = null
  private painting = false
  private last: View | null = null
  private lastAt = 0

  plug(plugged: boolean, frozen = false) {
    this.current = plugged ? PLUGGED : null
    this.frozen = plugged && frozen
    if (plugged) return
    for (const watcher of this.watchers) {
      watcher.enqueue(bytes.encode('--\r\n'))
      watcher.close()
    }
    this.watchers.clear()
    this.rest()
  }

  /** Pictures one after another, for an <img>. */
  watch(): Response {
    if (!this.current) return new Response('no camera', { status: 404 })
    let watcher: Watcher
    const stream = new ReadableStream<Uint8Array>({
      start: controller => {
        watcher = controller
        this.watchers.add(watcher)
        // The first picture is for now.
        this.last = null
        watcher.enqueue(bytes.encode(`--${BOUNDARY}`))
      },
      cancel: () => {
        this.watchers.delete(watcher)
        if (!this.watchers.size) this.rest()
      },
    })
    return new Response(stream, {
      headers: {
        'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    })
  }

  /** `now` in seconds of real time. */
  publish(now: number, car: Sight) {
    if (!this.watchers.size || this.frozen || this.painting) return
    const { pose, obstacles, markings } = car.surroundings
    const view: View = { pose, obstacles, markings, night: car.get('environment.night'), lit: car.get('lights.reverse') }
    const pause = !this.last ? 0 : 1 / (same(view, this.last) ? STILL_HZ : MOVING_HZ)
    if (now - this.lastAt < pause) return
    // Late by less than a picture, the next one makes up for it: the engine only comes by every 20 ms.
    this.lastAt = now - this.lastAt < 2 * pause ? this.lastAt + pause : now
    this.last = view
    this.painting = true
    this.painter ??= this.hire()
    this.painter.postMessage(view)
  }

  private hire() {
    const painter = new Worker(new URL('./camera-worker.ts', import.meta.url).href)
    painter.onmessage = ({ data }: MessageEvent<Uint8Array>) => {
      if (painter !== this.painter) return
      this.painting = false
      if (!this.frozen) this.show(data)
    }
    return painter
  }

  private show(jpeg: Uint8Array) {
    // The next boundary goes with the picture: it is what tells an <img> that this one is whole.
    const head = bytes.encode(`\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`)
    const tail = bytes.encode(`\r\n--${BOUNDARY}`)
    const part = new Uint8Array(head.length + jpeg.length + tail.length)
    part.set(head)
    part.set(jpeg, head.length)
    part.set(tail, head.length + jpeg.length)
    for (const watcher of this.watchers) {
      // Behind a slow link, a picture is skipped rather than shown late.
      if (watcher.desiredSize! > 0) watcher.enqueue(part)
    }
  }

  private rest() {
    this.painter?.terminate()
    this.painter = null
    this.painting = false
  }
}
