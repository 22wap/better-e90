/**
 * - opening: no picture yet
 * - live: pictures keep coming
 * - unchecked: there is a picture, but nothing tells whether it still moves
 * - frozen: what is shown is no longer what is behind the car
 * - lost: no picture, trying again
 */
export type PictureState = 'opening' | 'live' | 'unchecked' | 'frozen' | 'lost'

export type SourceEvents = {
  /** A new picture has just been shown. */
  frame(): void
  /** A picture is shown, and its source will not tell about the next ones. */
  unchecked(): void
  /** It is over, or it never began. */
  failed(): void
}

/** Opens a camera. Returns the function that closes it. */
export type OpenSource = (events: SourceEvents) => () => void

/** Counted in turns rather than by the clock: a screen too busy to read the pictures must not find them frozen. */
const TURN_MS = 250
const FROZEN_TURNS = 4
const LOST_TURNS = 12
/** The first picture may take long: some cameras wake up first. */
const FIRST_TURNS = 20
const RETRY_TURNS = 4

/** Keeps a camera open, tells how far its picture can be trusted, and opens it again when it stops. Returns the function that ends it all. */
export function supervise(open: OpenSource, say: (state: PictureState) => void) {
  let state: PictureState = 'opening'
  let close: (() => void) | null = null
  /** Turns since the last picture, and since the camera was last opened or closed. */
  let silent = 0
  let age = 0
  let heard = false
  let timer: ReturnType<typeof setInterval> | undefined

  function become(next: PictureState) {
    if (next === state) return
    state = next
    say(next)
  }

  function stop() {
    const closing = close
    close = null
    closing?.()
    age = 0
    heard = false
  }

  function watch() {
    timer ??= setInterval(turn, TURN_MS)
  }

  function start() {
    stop()
    /** What a closed camera still says is not listened to. */
    let current = true
    const whenCurrent = (act: () => void) => () => {
      if (current) act()
    }
    const end = open({
      frame: whenCurrent(() => {
        silent = 0
        heard = true
        become('live')
      }),
      unchecked: whenCurrent(() => {
        silent = 0
        clearInterval(timer)
        timer = undefined
        become('unchecked')
      }),
      failed: whenCurrent(() => {
        stop()
        if (state === 'live' || state === 'unchecked') become('frozen')
        else if (state === 'opening') become('lost')
        watch()
      }),
    })
    close = () => {
      current = false
      end()
    }
  }

  function turn() {
    silent++
    age++
    if (state === 'live' && silent >= FROZEN_TURNS) become('frozen')
    if (silent >= (state === 'opening' ? FIRST_TURNS : LOST_TURNS)) become('lost')
    if (close ? (heard ? silent >= LOST_TURNS : age >= FIRST_TURNS) : age >= RETRY_TURNS) start()
  }

  watch()
  start()
  return () => {
    clearInterval(timer)
    stop()
  }
}
