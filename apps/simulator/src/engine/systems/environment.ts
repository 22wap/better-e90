import { bool, num, oneOf } from '@e90/protocol'
import { approach, defineSystem } from '../system'

const SWEEP_SECONDS = 0.8
const SWEEPS_AFTER_WASH = 3
const SLOW_PERIOD = 1.5
const FAST_PERIOD = 1

const NIGHT_BELOW = 20
const DAY_ABOVE = 30
const ICE_AT = 3
const ICE_OVER_ABOVE = 5

/** Seconds from one sweep to the next in automatic mode: a few drops wait about 10 s, a downpour none. */
const automaticPeriod = (rain: number) => (rain < 3 ? Infinity : FAST_PERIOD + 9 * (1 - rain / 100) ** 2)

const wiperPeriod = (mode: string, rain: number) =>
  mode === 'fast' ? FAST_PERIOD : mode === 'slow' ? SLOW_PERIOD : mode === 'auto' ? automaticPeriod(rain) : Infinity

export const environment = defineSystem({
  name: 'environment',
  label: 'Météo et dehors',
  inputs: {
    temperature: num('Température réelle', { unit: '°C', min: -40, max: 50, step: 0.5, default: 15 }),
    rain: num('Pluie', { unit: '%', min: 0, max: 100 }),
    brightness: num('Luminosité', { unit: '%', min: 0, max: 100, default: 80 }),
    sun: num('Soleil', { unit: '%', min: 0, max: 100, default: 40 }),
    altitude: num('Altitude', { unit: 'm', min: 0, max: 3000, step: 10, default: 60 }),
    wiperLever: oneOf("Commande d'essuie-glaces", ['off', 'single', 'auto', 'slow', 'fast']),
    washer: bool('Lave-glace'),
  },
  create() {
    let sensor: number | null = null
    let night = false
    let ice = false
    let sinceSweep = Infinity
    let sweepsAsked = 0
    let washing = false
    let leverHeld = false
    return {
      step({ dt, get, set, inputs, setInput }) {
        // No sunshine without daylight, whatever the two handles say.
        const sun = Math.min(inputs.sun, inputs.brightness)

        // The sensor sits in the front bumper: without airflow it bakes in the sun and in the heat of the engine bay.
        const still = Math.exp(-get('drive.speed') / 15)
        const engineHeat = Math.max(0, get('engine.coolantTemperature') - inputs.temperature) * 0.08
        const felt = inputs.temperature + still * (engineHeat + sun * 0.04)
        sensor = approach(sensor ?? inputs.temperature, felt, 20 + 100 * still, dt)
        const shown = Math.round(sensor * 2) / 2
        set('environment.outsideTemperature', shown)
        ice = ice ? shown < ICE_OVER_ABOVE : shown <= ICE_AT
        set('environment.iceRisk', ice)

        set('environment.rain', inputs.rain)
        set('environment.brightness', inputs.brightness)
        set('environment.sun', sun)
        night = night ? inputs.brightness < DAY_ABOVE : inputs.brightness <= NIGHT_BELOW
        set('environment.night', night)
        set('environment.pressure', 1013.25 * (1 - inputs.altitude / 44331) ** 5.2559)

        const terminal = get('power.terminal')
        const plugged = terminal !== 'off' && terminal !== 'keyIn'
        // Cranking takes all the current: the blades stop where they are and finish afterwards.
        const powered = plugged && terminal !== 'cranking'
        const released = washing && !inputs.washer
        washing = powered && inputs.washer
        set('environment.washer', washing)
        if (!plugged) sweepsAsked = 0
        else if (released) sweepsAsked = SWEEPS_AFTER_WASH
        if (powered) sinceSweep += dt

        if (inputs.wiperLever !== 'single') leverHeld = false
        else if (!plugged) setInput('wiperLever', 'off')
        else if (!leverHeld) {
          leverHeld = true
          sweepsAsked = Math.max(1, sweepsAsked)
        } else if (sweepsAsked === 0 && sinceSweep >= SWEEP_SECONDS) setInput('wiperLever', 'off')

        const mode = inputs.wiperLever
        if (powered && sinceSweep > (sweepsAsked > 0 ? FAST_PERIOD : wiperPeriod(mode, inputs.rain))) {
          sinceSweep = 0
          sweepsAsked = Math.max(0, sweepsAsked - 1)
        }
        set('environment.wipers', plugged ? mode : 'off')
        set('environment.wiping', powered && sinceSweep < SWEEP_SECONDS)
      },
      commands: {
        'environment.wipe': (_, { get }) => {
          const terminal = get('power.terminal')
          if (terminal !== 'accessory' && terminal !== 'on') return 'contact coupé'
          sweepsAsked = Math.max(1, sweepsAsked)
        },
      },
    }
  },
})
