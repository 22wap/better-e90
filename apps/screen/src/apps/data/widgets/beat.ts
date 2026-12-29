const PERIOD_MS = 80

const drawings = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

/** Draws again and again, all the drawings of a page at the same moment: they share one picture instead of asking for one each. Returns what stops it. */
export function onBeat(draw: () => void) {
  drawings.add(draw)
  timer ??= setInterval(() => drawings.forEach(draw => draw()), PERIOD_MS)
  return () => {
    drawings.delete(draw)
    if (drawings.size) return
    clearInterval(timer)
    timer = undefined
  }
}
