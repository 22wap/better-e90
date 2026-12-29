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
    reverse: useSignal('drive.reverse'),
    neutral,
    clutch: useSignal('drive.clutchPressed'),
  }
}

export function usePedals() {
  return {
    accelerator: useSignal('drive.acceleratorPedal'),
    brake: useSignal('drive.brakePressed'),
    brakePressure: useSignal('drive.brakePressure'),
    clutch: useSignal('drive.clutchPressed'),
  }
}

/** Pressure at each wheel, in bar: they differ when the stability control brakes one of them. */
export function useBrakes() {
  return {
    frontLeft: useSignal('drive.brakePressureFrontLeft'),
    frontRight: useSignal('drive.brakePressureFrontRight'),
    rearLeft: useSignal('drive.brakePressureRearLeft'),
    rearRight: useSignal('drive.brakePressureRearRight'),
  }
}

export function useCruise() {
  return {
    active: useSignal('drive.cruiseActive'),
    target: useSignal('drive.cruiseTarget'),
  }
}

export function useHandbrake() {
  return { engaged: useSignal('drive.handbrake') }
}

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
    yawRate: useSignal('drive.yawRate'),
    wheelFrontLeft: useSignal('drive.wheelFrontLeft'),
    wheelFrontRight: useSignal('drive.wheelFrontRight'),
    wheelRearLeft: useSignal('drive.wheelRearLeft'),
    wheelRearRight: useSignal('drive.wheelRearRight'),
  }
}

export function useStability() {
  const state = useSignal('drive.stability')
  return {
    state,
    intervening: computed(() => state.value === 'intervening'),
    /** The driver asked for less help, or none. */
    reduced: computed(() => state.value === 'dtc' || state.value === 'off'),
  }
}
