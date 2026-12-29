import type { CommandArgs, SignalValue } from '@e90/protocol'
import { computed } from 'vue'
import { useCommand, useSignal } from '../car'

export type WindowName = CommandArgs<'body.moveWindow'>['window']
export type WindowAction = CommandArgs<'body.moveWindow'>['action']
export type Opening = 'frontLeft' | 'frontRight' | 'rearLeft' | 'rearRight' | 'bonnet' | 'boot'
export type LockState = SignalValue<'body.lock'>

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

export function useBoot() {
  const run = useCommand('body.openBoot')
  return { open: useSignal('body.boot'), openIt: () => run({}) }
}

/** Openings in %, 0 = closed. */
export function useWindows() {
  const run = useCommand('body.moveWindow')
  return {
    frontLeft: useSignal('body.windowFrontLeft'),
    frontRight: useSignal('body.windowFrontRight'),
    rearLeft: useSignal('body.windowRearLeft'),
    rearRight: useSignal('body.windowRearRight'),
    move: (window: WindowName, action: WindowAction) => run({ window, action }),
  }
}

export function useLock() {
  const state = useSignal('body.lock')
  const run = useCommand('body.lock')
  return {
    state,
    /** The whole car: false when only the driver door is unlocked. */
    locked: computed(() => (state.value === null ? null : state.value === 'locked' || state.value === 'secured')),
    lock: () => run({ action: 'lock' }),
    unlock: () => run({ action: 'unlock' }),
    unlockDriver: () => run({ action: 'unlockDriver' }),
  }
}

export const useAlarm = () => ({ state: useSignal('body.alarm') })

/** The key: button being pressed, and state of its own battery. */
export const useRemote = () => ({ button: useSignal('body.remoteButton'), battery: useSignal('body.keyBattery') })

export function useMirrors() {
  const run = useCommand('body.foldMirrors')
  return { folded: useSignal('body.mirrorsFolded'), fold: (folded: boolean) => run({ folded }) }
}

/** Belts: true when fastened. */
export function useBelts() {
  return {
    driver: useSignal('body.beltDriver'),
    passenger: useSignal('body.beltPassenger'),
    passengerSeated: useSignal('body.passengerSeated'),
  }
}
