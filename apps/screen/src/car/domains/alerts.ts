import { checkControl, type CheckControlSeverity } from '@e90/protocol'
import { computed } from 'vue'
import { useSignal } from '../car'

/** `label` is null when the catalogue does not know this number: show the number itself. */
export type Alert = { number: number; label: string | null; severity: CheckControlSeverity }

const rank: Record<CheckControlSeverity, number> = { stop: 0, warning: 1, info: 2 }

function describe(number: number): Alert {
  const known = checkControl[number]
  // The car raised something we cannot rank: worth a look, never hidden among the infos.
  return { number, label: known?.label ?? null, severity: known?.severity ?? 'warning' }
}

/** What the instrument cluster is warning about, most severe first. */
export function useAlerts() {
  const numbers = useSignal('alerts.checkControl')
  const list = computed(() => numbers.value?.map(describe).sort((a, b) => rank[a.severity] - rank[b.severity]) ?? null)
  return {
    /** null: the car is not saying. Empty: nothing to report. */
    list,
    worst: computed(() => list.value?.[0]?.severity ?? null),
  }
}

export function useFaultCodes() {
  return { codes: useSignal('alerts.faultCodes') }
}

/** Kilometres left before each service, negative once overdue. */
export function useService() {
  return {
    oil: useSignal('alerts.serviceOilDistance'),
    brakeFront: useSignal('alerts.serviceBrakeFrontDistance'),
    brakeRear: useSignal('alerts.serviceBrakeRearDistance'),
    /** Wear sensor in the pads: `first` contact, then `worn`. */
    brakePadSensor: useSignal('alerts.brakePadSensor'),
  }
}

export function useFluids() {
  return {
    coolantLow: useSignal('alerts.coolantLow'),
    washerLow: useSignal('alerts.washerFluidLow'),
    brakeLow: useSignal('alerts.brakeFluidLow'),
    oilPressureLow: useSignal('alerts.oilPressureLow'),
  }
}

/** This car only says that a tyre is losing pressure, not which one nor how much. */
export function useTyres() {
  return { pressureAlert: useSignal('alerts.tyrePressure') }
}

export function useSeatbeltReminder() {
  return { active: useSignal('alerts.seatbelt') }
}
