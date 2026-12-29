import { signals } from '@e90/protocol'
import { computed } from 'vue'
import { useSignal } from '../car'

const TANK_LITRES = signals['trip.fuelLevel'].max

export function useFuel() {
  const litres = useSignal('trip.fuelLevel')
  return {
    litres,
    /** 0 to 1 of a full tank. */
    share: computed(() => (litres.value === null ? null : litres.value / TANK_LITRES)),
    reserve: useSignal('trip.fuelReserve'),
    range: useSignal('trip.range'),
  }
}

export function useConsumption() {
  return {
    /** L/100 km */
    now: useSignal('trip.consumptionNow'),
    /** L/100 km */
    average: useSignal('trip.consumptionAverage'),
    /** L/h, the one that means something at a standstill. */
    rate: useSignal('trip.fuelRate'),
  }
}

export function useTrip() {
  return {
    distance: useSignal('trip.distance'),
    /** Seconds */
    duration: useSignal('trip.duration'),
    averageSpeed: useSignal('trip.speedAverage'),
  }
}

export function useOdometer() {
  return { distance: useSignal('trip.odometer') }
}
