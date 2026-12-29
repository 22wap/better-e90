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
  /** The car may tell the same thing by a signal of its own, and only by it. */
  const told = [
    { number: 212, by: useSignal('alerts.oilPressureLow') },
    { number: 74, by: useSignal('alerts.brakeFluidLow') },
    { number: 63, by: useSignal('alerts.tyrePressure') },
    { number: 166, by: useSignal('alerts.coolantLow') },
  ]
  const list = computed(() => {
    const alone = told.filter(({ number, by }) => by.value === true && !numbers.value?.includes(number)).map(({ number }) => number)
    if (!numbers.value && !alone.length) return null
    return [...(numbers.value ?? []), ...alone].map(describe).sort((a, b) => rank[a.severity] - rank[b.severity])
  })
  /** null: the car is not saying. Empty: nothing to report. */
  return { list }
}

export function useFaultCodes() {
  return { codes: useSignal('alerts.faultCodes') }
}
