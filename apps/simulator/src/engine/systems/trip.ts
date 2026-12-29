import { bool, num } from '@e90/protocol'
import { frictionTorque } from '../drivetrain'
import { approach, defineSystem } from '../system'

const TANK = 61
const RESERVE = 8
/** Energy in a litre of diesel, and the share of it that pushes the pistons. */
const JOULES_PER_LITRE = 35.8e6
const EFFICIENCY = 0.44
/** Burning the soot off the particulate filter takes late injections that give no torque. */
const REGENERATION_EXTRA = 1.25
/** The range follows the consumption of about this many last kilometres. */
const RECENT_KM = 30
/** Below this speed litres per 100 km mean nothing, in km/h. */
const ROLLING_SPEED = 5
const USUAL_CONSUMPTION = 5.9

export const trip = defineSystem({
  name: 'trip',
  label: 'Trajet et carburant',
  inputs: {
    refuel: num('Carburant versé', { unit: 'L', min: 0, max: TANK, step: 0.5 }),
    startFuel: num('Carburant au départ', { unit: 'L', min: 0, max: TANK, step: 0.5, default: 38 }),
    startOdometer: num('Kilométrage au départ', { unit: 'km', min: 0, max: 999999, default: 210000 }),
    resetTrip: bool('Remettre le trajet à zéro'),
  },
  create() {
    let startFuel: number | null = null
    let startOdometer: number | null = null
    let poured = 0
    // Kept apart from the signals: a faked gauge must not empty the tank.
    let tank = 0
    let odometer = 0
    let used = 0
    let distance = 0
    let duration = 0
    let recent = USUAL_CONSUMPTION
    let usual = USUAL_CONSUMPTION

    return {
      step({ dt, get, set, inputs, setInput }) {
        if (inputs.startFuel !== startFuel) tank = startFuel = inputs.startFuel
        if (inputs.startOdometer !== startOdometer) odometer = startOdometer = inputs.startOdometer
        tank = Math.min(TANK, tank + Math.max(0, inputs.refuel - poured))
        poured = inputs.refuel
        if (inputs.resetTrip) {
          used = distance = duration = 0
          usual = recent
          setInput('resetTrip', false)
        }

        const speed = get('drive.speed')
        const rpm = get('engine.rpm')
        let rate = 0
        if (get('engine.state') !== 'stopped') {
          // Burning fuel first beats the internal friction: with the injection cut, engine.torque is exactly its opposite.
          const watts = Math.max(0, get('engine.torque') + frictionTorque(rpm)) * rpm * (Math.PI / 30)
          rate = (watts / EFFICIENCY / JOULES_PER_LITRE) * 3600
          if (get('engine.dpfRegeneration') === 'active') rate *= REGENERATION_EXTRA
        }
        set('trip.fuelRate', rate)
        rate = get('trip.fuelRate')

        const burnt = (rate / 3600) * dt
        const travelled = (speed / 3600) * dt
        tank = Math.max(0, tank - burnt)
        odometer += travelled
        used += burnt
        distance += travelled
        if (get('engine.state') !== 'stopped' || get('engine.stopStartActive') || speed > 0) duration += dt
        recent += (burnt * 100 - recent * travelled) / RECENT_KM

        set('trip.odometer', odometer)
        set('trip.fuelLevel', tank)
        const level = get('trip.fuelLevel')
        set('trip.fuelReserve', level < RESERVE)
        set('trip.range', (level / Math.max(recent, 2)) * 100)
        const perHundred = Math.min(50, (rate / speed) * 100)
        set('trip.consumptionNow', speed < ROLLING_SPEED ? 0 : approach(get('trip.consumptionNow'), perHundred, 0.5, dt))
        // The first kilometre starts from the usual figure: pulling away would show a wild average.
        const unproven = Math.max(0, 1 - distance)
        set('trip.consumptionAverage', (used * 100 + usual * unproven) / (distance + unproven))
        set('trip.speedAverage', duration > 0 ? (distance / duration) * 3600 : 0)
        set('trip.distance', distance)
        set('trip.duration', duration)
      },
    }
  },
})
