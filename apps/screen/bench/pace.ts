/** What a stretch of time looked like from the page. */
export type Pace = {
  /** Seconds. */
  elapsed: number
  /** Refreshes of the display the page was ready for, and those it let go by. */
  ready: number
  missed: number
  /** Longest time between two of them, in ms. */
  gap: number
  /** Tasks of more than 50 ms, and the longest, in ms. */
  late: number
  longest: number
  /** From a finger on the glass to the next picture, the longest, in ms. Null without a touch. */
  answer: number | null
}

export type PaceWatch = {
  /** Several can be open at the same time. */
  begin(name: string): void
  /** After a touch, waits for its picture. */
  end(name: string): Promise<Pace>
}

/**
 * Follows the regularity of the pictures. Sent as text into the page by the bench, called by the trial on the head unit:
 * it must hold in one function, use nothing around it and leave no garbage behind.
 */
export function watchPace(): PaceWatch {
  const REFRESH = 1000 / 60
  /** The answer to a touch is told once its picture is on the glass. Under 16 ms, it is never told. */
  const ANSWER_WAIT = 1500
  const open = new Map<string, Pace & { startedAt: number }>()
  const touched = new Set<{ startedAt: number; answer: number | null }>()
  let last = performance.now()

  function tick(now: number) {
    const gap = now - last
    last = now
    for (const pace of open.values()) {
      pace.ready++
      pace.missed += Math.max(0, Math.round(gap / REFRESH) - 1)
      pace.gap = Math.max(pace.gap, gap)
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  new PerformanceObserver(list => {
    for (const { duration, startTime } of list.getEntries()) {
      for (const pace of open.values()) {
        if (startTime < pace.startedAt) continue
        pace.late++
        pace.longest = Math.max(pace.longest, duration)
      }
    }
  }).observe({ type: 'longtask' })

  new PerformanceObserver(list => {
    for (const { name, duration, startTime } of list.getEntries()) {
      if (name !== 'pointerdown' && name !== 'pointerup' && name !== 'click') continue
      for (const pace of touched) if (startTime >= pace.startedAt) pace.answer = Math.max(pace.answer!, duration)
    }
  }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit)
  addEventListener(
    'pointerdown',
    () => {
      for (const pace of open.values()) {
        pace.answer = 16
        touched.add(pace)
      }
    },
    true,
  )

  return {
    begin(name) {
      open.set(name, { startedAt: performance.now(), elapsed: 0, ready: 0, missed: 0, gap: 0, late: 0, longest: 0, answer: null })
    },
    async end(name) {
      const pace = open.get(name)!
      open.delete(name)
      pace.elapsed = (performance.now() - pace.startedAt) / 1000
      if (touched.has(pace)) await new Promise(resolve => setTimeout(resolve, ANSWER_WAIT))
      touched.delete(pace)
      return pace
    },
  }
}
