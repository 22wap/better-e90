import { num } from '../fields'
import { broadcast, signal } from '../source'

/** cm. What a sensor says when nothing is within its reach (about 150 behind, 80 in front, 60 at the corners). */
export const NOTHING_NEAR = 255

/** The car's own parking sensors (PDC). null when they are not fitted, which is common in front, and perhaps when they rest. */
const sensor = (label: string) => signal(num(label, { unit: 'cm', min: 0, max: NOTHING_NEAR, default: NOTHING_NEAR }), broadcast('0x1C2'), 10)

export const parking = {
  'parking.rearLeft': sensor('Obstacle arrière gauche'),
  'parking.rearLeftMid': sensor('Obstacle arrière centre gauche'),
  'parking.rearRightMid': sensor('Obstacle arrière centre droit'),
  'parking.rearRight': sensor('Obstacle arrière droit'),
  'parking.frontLeft': sensor('Obstacle avant gauche'),
  'parking.frontLeftMid': sensor('Obstacle avant centre gauche'),
  'parking.frontRightMid': sensor('Obstacle avant centre droit'),
  'parking.frontRight': sensor('Obstacle avant droit'),
}
