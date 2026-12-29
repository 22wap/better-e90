import { useSignal } from '../car'

export function useLamps() {
  return {
    parking: useSignal('lights.parking'),
    lowBeam: useSignal('lights.lowBeam'),
    highBeam: useSignal('lights.highBeam'),
    fogFront: useSignal('lights.fogFront'),
    fogRear: useSignal('lights.fogRear'),
    brake: useSignal('lights.brake'),
    reverse: useSignal('lights.reverse'),
  }
}

export function useIndicators() {
  return {
    side: useSignal('lights.indicator'),
    /** Follows the blinking of the real lamps: draw from this, not from a timer. */
    lit: useSignal('lights.indicatorLit'),
  }
}

/** Level in %. */
export const useInteriorLight = () => ({ level: useSignal('lights.interior') })
