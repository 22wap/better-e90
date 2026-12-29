import { computed } from 'vue'
import { useSignal } from '../car'

export type WindowName = 'frontLeft' | 'frontRight' | 'rearLeft' | 'rearRight'
export type Opening = WindowName | 'bonnet' | 'boot'

const openings: readonly Opening[] = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight', 'bonnet', 'boot']

/** Everything that opens on a hinge: true when open. The driver sits front left. */
export function useDoors() {
  const doors = {
    frontLeft: useSignal('body.doorFrontLeft'),
    frontRight: useSignal('body.doorFrontRight'),
    rearLeft: useSignal('body.doorRearLeft'),
    rearRight: useSignal('body.doorRearRight'),
    bonnet: useSignal('body.bonnet'),
    boot: useSignal('body.boot'),
  }
  /** Those known to be open. */
  const open = computed(() => openings.filter(name => doors[name].value === true))
  return {
    ...doors,
    open,
    /** null: none is known to be open, but at least one is unknown. */
    anyOpen: computed(() => (open.value.length > 0 ? true : openings.some(name => doors[name].value === null) ? null : false)),
  }
}

/** Openings in %, 0 = closed. */
export function useWindows() {
  return {
    frontLeft: useSignal('body.windowFrontLeft'),
    frontRight: useSignal('body.windowFrontRight'),
    rearLeft: useSignal('body.windowRearLeft'),
    rearRight: useSignal('body.windowRearRight'),
  }
}

export function useLock() {
  const state = useSignal('body.lock')
  /** The whole car: false when only the driver door is unlocked. */
  return { locked: computed(() => (state.value === null ? null : state.value === 'locked' || state.value === 'secured')) }
}

export const useMirrors = () => ({ folded: useSignal('body.mirrorsFolded') })

/** Belts: true when fastened. */
export function useBelts() {
  return {
    driver: useSignal('body.beltDriver'),
    passenger: useSignal('body.beltPassenger'),
    passengerSeated: useSignal('body.passengerSeated'),
  }
}
