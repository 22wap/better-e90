import { NOTHING_NEAR } from '@e90/protocol'
import { computed } from 'vue'
import { useSignal } from '../car'

/** From left to right, seen from above with the front of the car upwards. */
export const rearSensors = ['rearLeft', 'rearLeftMid', 'rearRightMid', 'rearRight'] as const
export const frontSensors = ['frontLeft', 'frontLeftMid', 'frontRightMid', 'frontRight'] as const
export type SensorName = (typeof rearSensors)[number] | (typeof frontSensors)[number]

/** cm. null: no such sensor, or it says nothing. Infinity: nothing within its reach. */
export type Distance = number | null

/** What the car's own parking sensors see. */
export function useParkingSensors() {
  const read = (name: SensorName) => {
    const signal = useSignal(`parking.${name}`)
    return computed((): Distance => (signal.value === null || signal.value < NOTHING_NEAR ? signal.value : Infinity))
  }
  const rear = rearSensors.map(read)
  const front = frontSensors.map(read)
  const nearestOf = (sensors: typeof rear) =>
    computed((): Distance => sensors.reduce<Distance>((nearest, { value }) => (value === null ? nearest : Math.min(value, nearest ?? Infinity)), null))
  const nearestRear = nearestOf(rear)
  const nearestFront = nearestOf(front)
  return {
    /** In the order of `rearSensors` and `frontSensors`. */
    rear,
    front,
    nearestRear,
    nearestFront,
    /** null without any sensor. */
    nearest: nearestOf([nearestRear, nearestFront]),
  }
}
