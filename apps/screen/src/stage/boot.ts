/** The starting animation, as a function of time so that it can be tuned and tested. */
export type BootFrame = {
  /** Flat logo, 0..1. */
  logo: number
  /** 1: the camera faces the badge of the 3D car, right where the flat logo is. 0: the car stands in its place. */
  badge: number
  /** 3D car, 0..1. */
  car: number
  /** 0: car alone in the middle. 1: showroom placement, map in its corner. */
  settle: number
  /** The figures and the side bar come in, together. */
  revealed: boolean
  done: boolean
}

/** Radius of the flat logo, in pixels: the camera starts at the distance where the badge has this size. */
export const LOGO_RADIUS = 104

/** Seconds: [from, to]. The car appears under the logo, which then melts away; only after that does the camera leave. */
export const LOGO_IN = [0.2, 1] as const
const CAR_IN = [1.5, 2.1] as const
const LOGO_OUT = [1.9, 2.4] as const
const PULL_BACK = [2.2, 4.6] as const
const SETTLE = [2.7, 4.8] as const
const REVEAL = 3.7

/** The logo alone, still: here the animation can wait as long as it takes for the car and the map to be prepared. */
export const LOGO_ALONE = CAR_IN[0]

export const soft = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

export function bootFrame(seconds: number): BootFrame {
  const between = ([start, end]: readonly [number, number]) => Math.min(1, Math.max(0, (seconds - start) / (end - start)))
  return {
    logo: soft(between(LOGO_IN)) - soft(between(LOGO_OUT)),
    badge: 1 - soft(between(PULL_BACK)),
    car: soft(between(CAR_IN)),
    settle: between(SETTLE),
    revealed: seconds >= REVEAL,
    done: seconds >= SETTLE[1],
  }
}
