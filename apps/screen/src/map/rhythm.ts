/** Pixels under which a new picture would not be seen, and over which each one counts. */
const VISIBLE_SHIFT = 0.1
const FAST_SHIFT = 2.5
/** Between the two, one frame in two of a 60 Hz display is enough. */
const CALM_PERIOD_MS = 30
/** Longer than one frame of a 60 Hz display: the picture before was too much for it. */
const MISSED_MS = 22
const MEMORY = 0.1
const OFTEN = 0.3
const NEARLY_NEVER = 0.02

/**
 * Chooses which frames of the display get a new picture of the map. The eye forgives thirty pictures a second,
 * not an uneven step: when the head unit cannot draw them all, it draws one in two, and goes on so until it breathes again.
 */
export function createRhythm() {
  let frameAt = -Infinity
  let drawnAt = -Infinity
  /** Share of the last pictures that made the display miss a frame. */
  let missed = 0
  let short = false

  return {
    /** `now`: ms. `moved`: pixels since the last picture. */
    due(now: number, moved: number) {
      const drew = frameAt === drawnAt
      if (drew) missed += (Number(now - frameAt > MISSED_MS) - missed) * MEMORY
      if (missed > OFTEN) short = true
      else if (missed < NEARLY_NEVER) short = false
      frameAt = now
      const calm = short || moved <= FAST_SHIFT
      if (calm && (moved < VISIBLE_SHIFT || now - drawnAt < CALM_PERIOD_MS)) return false
      drawnAt = now
      return true
    },
  }
}
