import { computed } from 'vue'
import { useCommand, useSignal, type SignalRef } from '../car'

const KW_PER_CH = 0.73549875

export function useEngine() {
  const state = useSignal('engine.state')
  const power = useSignal('engine.power')
  return {
    state,
    running: computed(() => state.value === 'running'),
    rpm: useSignal('engine.rpm'),
    load: useSignal('engine.load'),
    torque: useSignal('engine.torque'),
    powerKw: power,
    powerCh: computed(() => (power.value === null ? null : power.value / KW_PER_CH)),
  }
}

export function useCoolant() {
  return {
    temperature: useSignal('engine.coolantTemperature'),
    /** Radiator fan, in % of its full speed. */
    fan: useSignal('engine.coolingFan'),
  }
}

export function useOil() {
  return {
    temperature: useSignal('engine.oilTemperature'),
    /** Millimetres in the sump, as the level sensor gives it. */
    level: useSignal('engine.oilLevel'),
  }
}

/** Absolute pressures in hPa, and what a boost gauge shows: bar above the air outside. */
export function useTurbo() {
  const outside = useSignal('environment.pressure')
  const pressure = useSignal('engine.boostPressure')
  const target = useSignal('engine.boostTarget')
  const relative = (absolute: SignalRef<'engine.boostPressure' | 'engine.boostTarget'>) =>
    computed(() => (absolute.value === null || outside.value === null ? null : (absolute.value - outside.value) / 1000))
  return { pressure, target, boost: relative(pressure), boostTarget: relative(target), actuator: useSignal('engine.turboActuator') }
}

export function useRail() {
  return {
    pressure: useSignal('engine.railPressure'),
    target: useSignal('engine.railTarget'),
    fuelTemperature: useSignal('engine.fuelTemperature'),
  }
}

export function useAirIntake() {
  return {
    /** After the turbo and its cooler. */
    temperature: useSignal('engine.chargeAirTemperature'),
    mass: useSignal('engine.airMass'),
    /** Exhaust gas recirculation valve, in %. */
    egr: useSignal('engine.egrPosition'),
  }
}

export function useGlowPlugs() {
  return {
    lamp: useSignal('engine.glowLamp'),
    power: useSignal('engine.glowPower'),
  }
}

export function useExhaust() {
  return {
    beforeFilter: useSignal('engine.exhaustTemperature'),
    beforeCatalyst: useSignal('engine.catalystTemperature'),
  }
}

export function useParticleFilter() {
  const state = useSignal('engine.dpfRegeneration')
  return {
    soot: useSignal('engine.dpfSoot'),
    ash: useSignal('engine.dpfAsh'),
    pressure: useSignal('engine.dpfPressure'),
    /** Kilometres since the last regeneration. */
    distance: useSignal('engine.dpfDistance'),
    /** Usual kilometres between two regenerations. */
    interval: useSignal('engine.dpfInterval'),
    /** Successful regenerations since the filter is fitted. */
    regenerations: useSignal('engine.dpfRegenerations'),
    /** Kilometres before the filter itself is worn out. */
    remaining: useSignal('engine.dpfRemaining'),
    state,
    regenerating: computed(() => state.value === 'active'),
  }
}

export function useStopStart() {
  const run = useCommand('engine.setStopStart')
  const blocker = useSignal('engine.stopStartBlocker')
  return {
    enabled: useSignal('engine.stopStartEnabled'),
    /** The engine is off because stop-start cut it. */
    active: useSignal('engine.stopStartActive'),
    /** Why the engine would not be cut now. null: nothing prevents it, or the car is not saying. */
    blocker: computed(() => blocker.value || null),
    set: (enabled: boolean) => run({ enabled }),
  }
}

export type WarmUp = 'cold' | 'warming' | 'ready'

const warmUp = (temperature: number, warmingFrom: number, readyFrom: number): WarmUp =>
  temperature >= readyFrom ? 'ready' : temperature >= warmingFrom ? 'warming' : 'cold'

/** Whether the engine may be pushed. Coolant heats up before oil, so it has to be hotter to mean the same. */
export function useWarmUp() {
  const oil = useSignal('engine.oilTemperature')
  const coolant = useSignal('engine.coolantTemperature')
  return {
    state: computed(() => {
      if (oil.value !== null) return warmUp(oil.value, 50, 75)
      return coolant.value === null ? null : warmUp(coolant.value, 60, 85)
    }),
  }
}
