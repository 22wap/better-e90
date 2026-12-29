import type { CommandArgs, SignalValue } from '@e90/protocol'
import { useCommand, useSignal } from '../car'

/** Lamps the screen may switch. Brake and reverse lamps can only be read. */
export type SwitchableLamp = CommandArgs<'lights.setLamp'>['lamp']
export type LightSwitchPosition = CommandArgs<'lights.setSwitch'>['position']
export type IndicatorSide = SignalValue<'lights.indicator'>

export function useLamps() {
  const run = useCommand('lights.setLamp')
  const runSwitch = useCommand('lights.setSwitch')
  return {
    switchPosition: useSignal('lights.switch'),
    setSwitch: (position: LightSwitchPosition) => runSwitch({ position }),
    parking: useSignal('lights.parking'),
    lowBeam: useSignal('lights.lowBeam'),
    highBeam: useSignal('lights.highBeam'),
    fogFront: useSignal('lights.fogFront'),
    fogRear: useSignal('lights.fogRear'),
    brake: useSignal('lights.brake'),
    reverse: useSignal('lights.reverse'),
    set: (lamp: SwitchableLamp, on: boolean) => run({ lamp, on }),
  }
}

export function useIndicators() {
  const run = useCommand('lights.setIndicator')
  return {
    side: useSignal('lights.indicator'),
    /** Follows the blinking of the real lamps: draw from this, not from a timer. */
    lit: useSignal('lights.indicatorLit'),
    set: (indicator: IndicatorSide) => run({ indicator }),
  }
}

/** What the driver's hand does on the stalk, whatever the lamps then do. */
export const useLightStalk = () => ({ position: useSignal('lights.stalk') })

/** Level in %; front and rear: true when that ceiling lamp is on. */
export function useInteriorLight() {
  const run = useCommand('lights.setInterior')
  return {
    level: useSignal('lights.interior'),
    front: useSignal('lights.interiorFront'),
    rear: useSignal('lights.interiorRear'),
    set: (level: number) => run({ level }),
  }
}

/** Brightness chosen by the driver for the instruments, in %. */
export const useDashDimmer = () => ({ level: useSignal('lights.dashDimmer') })

export const useFailedBulbs = () => ({ bulbs: useSignal('lights.failedBulbs') })
