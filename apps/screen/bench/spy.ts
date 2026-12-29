import type { PaceWatch } from './pace'

export type Drawn = { pictures: number; draws: number; triangles: number }

export type Counts = {
  map: Drawn
  car: Drawn
  /** Buffers and textures sent. */
  uploads: number
  /** Buffers and textures created and not deleted. */
  held: number
}

declare global {
  interface Window {
    bench: { counts: Counts; pace: PaceWatch; /** Resolves with the first picture where `selector` matches, fails after 20 s. */ until(selector: string): Promise<void>; /** From then on, draws are counted and not done: only the work of the page is left. */ lighten(): void }
  }
}

/** Runs in the page before anything else: counts what is asked of the graphics card, canvas by canvas. */
export function spy(pace: PaceWatch) {
  const counts: Counts = {
    map: { pictures: 0, draws: 0, triangles: 0 },
    car: { pictures: 0, draws: 0, triangles: 0 },
    uploads: 0,
    held: 0,
  }
  const awaited = new Map<string, () => void>()
  const drawn = new Set<Drawn>()
  const canvases = new WeakMap<object, Drawn>()
  const canvasOf = (gl: WebGL2RenderingContext) => {
    const known = canvases.get(gl)
    if (known) return known
    const found = (gl.canvas as HTMLCanvasElement).className.includes('maplibre') ? counts.map : counts.car
    canvases.set(gl, found)
    return found
  }
  const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
  let dry = false
  /** `before` returns true to stop there. */
  const wrap = (name: string, before: (gl: WebGL2RenderingContext, args: any[]) => boolean | void) => {
    const original = gl[name]!
    gl[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
      if (!before(this, args)) return original.apply(this, args)
    }
  }
  const countDraws = (name: string, triangles: (args: number[]) => number) =>
    wrap(name, (gl, args) => {
      const canvas = canvasOf(gl)
      drawn.add(canvas)
      canvas.draws++
      if (args[0] === 4) canvas.triangles += triangles(args)
      return dry
    })
  countDraws('drawArrays', ([, , count]) => count! / 3)
  countDraws('drawElements', ([, count]) => count! / 3)
  countDraws('drawArraysInstanced', ([, , count, times]) => (count! / 3) * times!)
  countDraws('drawElementsInstanced', ([, count, , , times]) => (count! / 3) * times!)
  for (const name of ['bufferData', 'texImage2D', 'texSubImage2D']) wrap(name, () => void counts.uploads++)
  for (const name of ['createBuffer', 'createTexture']) wrap(name, () => void counts.held++)
  for (const name of ['deleteBuffer', 'deleteTexture']) wrap(name, (_, [object]) => void (object && counts.held--))
  window.bench = {
    counts,
    pace,
    until: selector =>
      new Promise((resolve, reject) => {
        awaited.set(selector, resolve)
        setTimeout(() => awaited.delete(selector) && reject(new Error(`${selector} never came`)), 20_000)
      }),
    lighten: () => void (dry = true),
  }
  const flush = () => {
    for (const canvas of drawn) canvas.pictures++
    drawn.clear()
    for (const [selector, resolve] of awaited) if (document.querySelector(selector) && awaited.delete(selector)) resolve()
    requestAnimationFrame(flush)
  }
  requestAnimationFrame(flush)
}
