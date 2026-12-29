import type { CommandArgs } from '@e90/protocol'
import { useCommand, useSignal } from '../car'

export type ClimateButton = CommandArgs<'climate.press'>['button']
export type AirflowButton = Extract<ClimateButton, 'windscreen' | 'face' | 'feet' | 'recirculation'>
export type DefrostButton = Extract<ClimateButton, 'defrostFront' | 'defrostRear'>
export type TemperatureSide = CommandArgs<'climate.setTemperature'>['side']

export function useClimate() {
  const pressButton = useCommand('climate.press')
  const runFan = useCommand('climate.setFan')
  return {
    on: useSignal('climate.on'),
    auto: useSignal('climate.auto'),
    compressor: useSignal('climate.compressor'),
    refrigerantPressure: useSignal('climate.refrigerantPressure'),
    maxCooling: useSignal('climate.maxCooling'),
    residualHeat: useSignal('climate.residualHeat'),
    fan: useSignal('climate.fan'),
    setFan: (level: number) => runFan({ level }),
    press: (button: ClimateButton) => pressButton({ button }),
  }
}

export function useTemperatureSetpoints() {
  const run = useCommand('climate.setTemperature')
  return {
    left: useSignal('climate.setpointLeft'),
    right: useSignal('climate.setpointRight'),
    set: (side: TemperatureSide, temperature: number) => run({ side, temperature }),
  }
}

export function useAirflow() {
  const run = useCommand('climate.press')
  return {
    windscreen: useSignal('climate.airWindscreen'),
    face: useSignal('climate.airFace'),
    feet: useSignal('climate.airFeet'),
    recirculation: useSignal('climate.recirculation'),
    press: (button: AirflowButton) => run({ button }),
  }
}

export function useDefrost() {
  const run = useCommand('climate.press')
  return {
    front: useSignal('climate.defrostFront'),
    rear: useSignal('climate.defrostRear'),
    press: (button: DefrostButton) => run({ button }),
  }
}

export function useCabin() {
  return {
    temperature: useSignal('climate.cabinTemperature'),
    evaporator: useSignal('climate.evaporatorTemperature'),
    /** Air blown out of the vents. */
    vent: useSignal('climate.ventTemperature'),
  }
}
