/** The flat roundel, as shapes both an SVG and a canvas can draw: the logo of the start and the badge of the 3D car are the same picture. */
export const ROUNDEL_SIZE = 200

type Shape = { d: string; fill: string; /** Degrees clockwise from the top, for what sits on the ring. */ angle?: number }

const ring = (radius: number) => `M0 ${-radius}A${radius} ${radius} 0 1 1 0 ${radius}A${radius} ${radius} 0 1 1 0 ${-radius}Z`
const INNER = 57
const quarter = (x: number, y: number) => `M0 0L${x} 0A${INNER} ${INNER} 0 0 ${x * y > 0 ? 1 : 0} 0 ${y}Z`

const LIGHT = '#f4f5f6'
const BLACK = '#0a0b0c'
const BLUE = '#0a6ebd'

/** Distance from the centre to the middle of the letters. */
export const LETTERS = 78

/** Centred on 0, y down, from back to front. */
export const roundel: Shape[] = [
  { d: ring(100), fill: LIGHT },
  { d: ring(97), fill: BLACK },
  { d: ring(INNER + 2.5), fill: LIGHT },
  { d: quarter(-INNER, -INNER), fill: BLUE },
  { d: quarter(INNER, INNER), fill: BLUE },
  {
    d: 'M-8 -11.5H2C6.2 -11.5 8.4 -9.2 8.4 -5.8C8.4 -3.3 7.1 -1.4 5 -.5C7.8 .2 9.2 2.4 9.2 5.2C9.2 9.1 6.5 11.5 2 11.5H-8ZM-3.4 -7.6V-2.3H1C2.8 -2.3 3.8 -3.2 3.8 -4.9C3.8 -6.6 2.8 -7.6 1 -7.6ZM-3.4 1.4V7.6H1.4C3.4 7.6 4.5 6.4 4.5 4.5C4.5 2.6 3.4 1.4 1.4 1.4Z',
    fill: LIGHT,
    angle: -45,
  },
  { d: 'M-11.5 11.5V-11.5H-5.4L0 3.8L5.4 -11.5H11.5V11.5H7V-3.6L1.8 11.5H-1.8L-7 -3.6V11.5Z', fill: LIGHT, angle: 0 },
  {
    d: 'M-14.6 -11.5H-9.8L-6.3 4.8L-2.4 -11.5H2.4L6.3 4.8L9.8 -11.5H14.6L8.9 11.5H3.9L0 -4.2L-3.9 11.5H-8.9Z',
    fill: LIGHT,
    angle: 45,
  },
]
