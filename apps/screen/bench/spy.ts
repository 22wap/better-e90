export type Counts = {
  /** Pictures drawn, by canvas. */
  frames: Record<string, number>
  draws: number
  triangles: number
  /** Buffers and textures sent. */
  uploads: number
  /** Tasks of more than 50 ms, and the longest since it was last put back to zero, in ms. */
  late: number
  longest: number
}

declare global {
  interface Window {
    bench: Counts
  }
}

/** Runs in the page before anything else: counts what is asked of the graphics card, canvas by canvas, and the frames that came late. */
export function spy() {
  const counts: Counts = { frames: {}, draws: 0, triangles: 0, uploads: 0, late: 0, longest: 0 }
  window.bench = counts
  const drawn = new Set<string>()
  const names = new WeakMap<object, string>()
  const nameOf = (gl: WebGL2RenderingContext) => {
    if (!names.has(gl)) {
      const { canvas } = gl
      names.set(gl, canvas instanceof HTMLCanvasElement ? (canvas.className.includes('maplibre') ? 'map' : 'car') : 'other')
    }
    return names.get(gl)!
  }
  const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: number[]) => unknown>
  const wrap = (name: string, triangles: (args: number[]) => number) => {
    const original = gl[name]!
    gl[name] = function (this: WebGL2RenderingContext, ...args: number[]) {
      drawn.add(nameOf(this))
      counts.draws++
      if (args[0] === 4) counts.triangles += triangles(args)
      return original.apply(this, args)
    }
  }
  wrap('drawArrays', ([, , count]) => count! / 3)
  wrap('drawElements', ([, count]) => count! / 3)
  wrap('drawArraysInstanced', ([, , count, times]) => (count! / 3) * times!)
  wrap('drawElementsInstanced', ([, count, , , times]) => (count! / 3) * times!)
  for (const name of ['bufferData', 'texImage2D', 'texSubImage2D']) {
    const original = gl[name]!
    gl[name] = function (this: WebGL2RenderingContext, ...args: number[]) {
      counts.uploads++
      return original.apply(this, args)
    }
  }
  const flush = () => {
    for (const name of drawn) counts.frames[name] = (counts.frames[name] ?? 0) + 1
    drawn.clear()
    requestAnimationFrame(flush)
  }
  requestAnimationFrame(flush)
  new PerformanceObserver(list => {
    for (const { duration } of list.getEntries()) {
      counts.late++
      counts.longest = Math.max(counts.longest, duration)
    }
  }).observe({ type: 'longtask', buffered: true })
}
