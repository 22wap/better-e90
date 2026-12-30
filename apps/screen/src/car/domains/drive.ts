import { computed } from 'vue'
import type { SignalValue } from '@e90/protocol'
import { useSignal } from '../car'

/** km/h under which the clutch may be down for long, and the lever anywhere. */
const CRAWL = 5

export function useSpeed() {
  return {
    /** km/h, always positive: `direction` says which way. */
    speed: useSignal('drive.speed'),
    /** What the car's own speedometer shows, a little above the real speed. */
    displayed: useSignal('drive.displayedSpeed'),
    direction: useSignal('drive.direction'),
  }
}

export function useGear() {
  const guessed = useSignal('drive.gear')
  const neutral = useSignal('drive.neutral')
  const { speed } = useSpeed()
  return {
    /** The car guesses it from the engine and the wheels: during a change it says neutral. The last one stands until the next, and none is known at a standstill. */
    gear: computed<SignalValue<'drive.gear'> | null>(before => {
      if (guessed.value !== 'N' || neutral.value !== false) return guessed.value
      return speed.value !== null && speed.value > CRAWL ? (before ?? null) : null
    }),
  }
}

export function useHandbrake() {
  return { engaged: useSignal('drive.handbrake') }
}

export const useReverse = () => ({ /** The reverse gear is in. */ engaged: useSignal('drive.reverse') })

export function useSteering() {
  return {
    /** Degrees at the steering wheel, positive to the left. */
    angle: useSignal('drive.steeringAngle'),
  }
}

export function useMotion() {
  return {
    accelerationLong: useSignal('drive.accelerationLong'),
    accelerationLat: useSignal('drive.accelerationLat'),
  }
}
