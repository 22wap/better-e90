import { useSignal } from '../car'

export function useOutsideTemperature() {
  return {
    temperature: useSignal('environment.outsideTemperature'),
    iceRisk: useSignal('environment.iceRisk'),
  }
}

/** Intensity in %. */
export const useRain = () => ({ intensity: useSignal('environment.rain') })

/** The blades moving right now, whatever the stalk asks for. */
export const useWipers = () => ({ wiping: useSignal('environment.wiping') })

/** Brightness in %. */
export const useDaylight = () => ({ brightness: useSignal('environment.brightness') })
