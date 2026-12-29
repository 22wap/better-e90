import { computed } from 'vue'
import { useSignal } from '../car'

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
  return {
    gear: useSignal('drive.gear'),
    reverse: useSignal('drive.reverse'),
    neutral: useSignal('drive.neutral'),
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
