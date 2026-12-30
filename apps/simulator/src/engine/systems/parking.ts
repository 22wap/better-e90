import { NOTHING_NEAR, oneOf, type SignalKey } from '@e90/protocol'
import { LONGEST_REACH, SENSORS, type Surroundings } from '../surroundings'
import { defineSystem } from '../system'

/** cm. Any closer, the echo comes back before the sensor listens: it only knows that something is there. */
const BLIND_UNDER = 20
/** Metres from everything after which the place is behind us: it can be chosen again. */
const LEFT_BEHIND = 60
/** km/h. Against an obstacle the wheels go on without the car; faster than this, it is a drive and no longer a parking. */
const DRIVEN_OFF = 15

/** True when the car has what gives this signal. */
export const isFitted = (key: SignalKey, { fitted }: Surroundings) =>
  fitted === 'both' || !key.startsWith('parking.') || (fitted === 'rear' && key.startsWith('parking.rear'))

export const parking = defineSystem({
  name: 'parking',
  label: 'Stationnement',
  inputs: {
    scene: oneOf('Autour de la voiture', ['clear', 'wall', 'garage', 'parallel', 'post', 'queue']),
    fitted: oneOf('Capteurs montés', ['both', 'rear', 'none']),
  },
  create({ surroundings }) {
    let scene = 'clear'
    return {
      step({ dt, get, set, inputs, setInput }) {
        surroundings.fitted = inputs.fitted
        if (inputs.scene !== scene) {
          scene = inputs.scene
          surroundings.lay(inputs.scene)
        }
        const direction = get('drive.direction')
        if (direction !== 'stopped') {
          const speed = (get('drive.speed') / 3.6) * (direction === 'backward' ? -1 : 1)
          // The yaw rate already changes sign in reverse: wheel to the left, the nose goes to the right.
          const moved = surroundings.move(speed * dt, ((get('drive.yawRate') * Math.PI) / 180) * dt)
          const over = moved ? surroundings.clearance > LEFT_BEHIND : get('drive.speed') > DRIVEN_OFF
          if (scene !== 'clear' && over) setInput('scene', 'clear')
        }

        const terminal = get('power.terminal')
        const awake = terminal === 'on' || terminal === 'cranking'
        const listening = awake && surroundings.clearance <= LONGEST_REACH
        for (const sensor of SENSORS) {
          const key = `parking.${sensor.name}` as const
          const distance = listening && isFitted(key, surroundings) ? surroundings.hear(sensor) * 100 : Infinity
          set(key, distance === Infinity ? NOTHING_NEAR : distance < BLIND_UNDER ? 0 : distance)
        }
      },
    }
  },
})
