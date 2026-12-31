import type { End } from './beeps'
import { STEPS } from './steps'
import { CAR } from './zones'

/** In cm, x from the axis of the car to the right, y from the front bumper backwards. */
type Curve = readonly [number, number, number, number, number, number]

/** A closed shape, the same on both sides of the axis: only its right half is written, from the axis and back to it. */
function symmetric(top: number, curves: readonly Curve[]) {
  const right = curves.map(curve => `C${curve.join(' ')}`)
  const left = curves
    .map(([ax, ay, bx, by], index) => {
      const [x, y] = index ? curves[index - 1]!.slice(4) : [0, top]
      return `C${-bx} ${by} ${-ax} ${ay} ${-x!} ${y}`
    })
    .reverse()
  return `M0 ${top}${right.join('')}${left.join('')}Z`
}

const HALF = CAR.width / 2
const END = CAR.length

export const body = symmetric(0, [
  [30, 0, 52, 3, 66, 9],
  [80, 16, 86, 30, 88, 50],
  [90, 72, HALF, 92, 90.5, 122],
  [89, 170, 89, 230, 90, 290],
  [HALF, 330, HALF, 370, 88.5, 402],
  [86, 427, 81, 439, 68, 446],
  [52, 451, 28, END, 0, END],
])
export const windscreen = symmetric(121, [
  [30, 121, 54, 127, 70, 143],
  [66, 158, 62, 174, 58, 190],
  [40, 181, 20, 178, 0, 178],
])
export const rearWindow = symmetric(306, [
  [20, 306, 40, 305, 56, 300],
  [59, 312, 63, 324, 67, 336],
  [46, 347, 22, 351, 0, 351],
])
export const bonnet = symmetric(14, [
  [28, 14, 42, 16, 52, 24],
  [66, 50, 72, 95, 72, 130],
  [54, 116, 28, 111, 0, 111],
])
export const boot = symmetric(361, [
  [24, 361, 48, 357, 69, 346],
  [73, 372, 73, 402, 66, 428],
  [46, 436, 22, 438, 0, 438],
])

/** On the right side: the left one is its mirror. */
export const sideWindow = 'M74.5 152L62 193C60.5 225 60.5 265 60 296L70.5 329C77 290 79 190 74.5 152Z'
export const mirror = 'M86 149L99 145C106 147 105 158 99 161L87 160Z'
export const headlamp = 'M53 7C68 10 79 18 84 36C74 33 60 25 53 15Z'
export const tailLamp = 'M88 404C86 426 80 438 67 445L54 443C67 436 76 424 79 402Z'

/** y of the hinge of each door, and its length. */
export const doors = { front: { hinge: 148, length: 90 }, rear: { hinge: 241, length: 80 } } as const

/** The sectors go around the bumpers, on circles that share a centre: this far from each end, and wide enough to clear the corners. */
const CENTRE = 118
const INNER_RADIUS = 138
export const STEP_WIDTH = 11
const STEP_GAP = 4
/** Degrees that one sensor covers, and what separates two of them. */
const SPREAD = 33
const BETWEEN = 2.4

/** One path per step, in the order of `STEPS`. `rank`: from left to right. */
export function sector(end: End, rank: number) {
  const back = end === 'rear' ? 1 : -1
  const centre = end === 'rear' ? END - CENTRE : CENTRE
  const from = (rank - 2) * SPREAD + BETWEEN / 2
  const point = (degrees: number, radius: number) => {
    const angle = (degrees * Math.PI) / 180
    return `${(radius * Math.sin(angle)).toFixed(1)} ${(centre + back * radius * Math.cos(angle)).toFixed(1)}`
  }
  return STEPS.map((_, step) => {
    const radius = INNER_RADIUS + (STEPS.length - 1 - step) * (STEP_WIDTH + STEP_GAP) + STEP_WIDTH / 2
    return `M${point(from, radius)}A${radius} ${radius} 0 0 ${end === 'rear' ? 0 : 1} ${point(from + SPREAD - BETWEEN, radius)}`
  })
}

/** What the drawing shows: x, y, width, height. All of it is as tall as the car and both its rows of sectors. */
export const frames = { all: '-215 -112 430 677', rear: '-215 302 430 263', front: '-215 -112 430 263' } as const
