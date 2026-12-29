import { bool, checkControl, oneOf, signals } from '@e90/protocol'
import { defineSystem } from '../system'

const severityRank = { stop: 0, warning: 1, info: 2 }
const bySeverity = (a: number, b: number) => severityRank[checkControl[a]!.severity] - severityRank[checkControl[b]!.severity]

const openings = [
  ['body.doorFrontRight', 14],
  ['body.doorFrontLeft', 15],
  ['body.doorRearLeft', 16],
  ['body.doorRearRight', 17],
  ['body.bonnet', 18],
  ['body.boot', 19],
] as const

/** By the names `lights.failedBulbs` gives. */
const bulbs = [
  ['Feu de croisement gauche', 120],
  ['Feu de croisement droit', 121],
  ['Clignotant avant gauche', 122],
  ['Clignotant arrière droit', 125],
  ['Feu stop droit', 134],
  ['Feu stop gauche', 136],
] as const

/** The tyre monitor compares wheel speeds: it needs minutes of real driving to be sure. */
const PUNCTURE_SECONDS = 180
const PUNCTURE_MIN_SPEED = 25
/** Longer than the lag of a healthy turbo. */
const LOW_BOOST_SECONDS = 5
const LOW_BOOST_GAP = 250
const NOT_CHARGING_SECONDS = 5
const FLAT_BATTERY_SECONDS = 10
/** Kilometres left when the first contact of the wear sensor breaks. */
const PADS_FIRST_CONTACT = 6000

export const alerts = defineSystem({
  name: 'alerts',
  label: 'Alertes',
  inputs: {
    tyreLeak: bool('Pneu qui se dégonfle'),
    brakePadsWorn: bool('Plaquettes avant usées'),
    coolantLow: bool('Liquide de refroidissement bas'),
    washerFluidLow: bool('Lave-glace presque vide'),
    brakeFluidLow: bool('Liquide de frein bas'),
    extraFault: oneOf('Panne', ['none', 'glowPlug', 'egrValve', 'dpfSensor', 'boostPressure', 'alternator']),
  },
  create() {
    let live = false
    /** In order of arrival. */
    const active: number[] = []
    let shown: readonly number[] = []
    let codes: readonly string[] = []

    let iceAnnounced = false
    let boiling = false
    let leakDriven = 0
    let lowBoost = 0
    let notCharging = 0
    let flatBattery = 0
    let odometer: number | null = null
    let driven = 0

    /** Shows a message once `raised`, then keeps it as long as `held`. */
    const report = (id: number, raised: boolean, held = raised) => {
      const index = active.indexOf(id)
      const on = live && (index < 0 ? raised : held)
      if (on === index >= 0) return
      if (on) active.push(id)
      else active.splice(index, 1)
      shown = active.toSorted(bySeverity)
    }
    const store = (code: string, present: boolean) => {
      if (live && present && !codes.includes(code)) codes = [...codes, code]
    }

    return {
      step({ dt, get, set, inputs }) {
        const terminal = get('power.terminal')
        const running = get('engine.state') === 'running'
        const speed = get('drive.speed')
        live = terminal === 'on' || terminal === 'cranking' || speed > 0

        for (const [opening, id] of openings) report(id, get(opening))

        const unbelted = !get('body.beltDriver') || (get('body.passengerSeated') && !get('body.beltPassenger'))
        report(46, unbelted && speed > 8, unbelted && speed > 0)
        const handbrake = get('drive.handbrake')
        report(55, handbrake && speed > 3, handbrake && speed > 0)

        const outside = get('environment.outsideTemperature')
        const freezing = outside <= 3
        report(79, freezing && !iceAnnounced, outside < 5)
        iceAnnounced = live && (iceAnnounced || freezing)

        report(275, get('trip.fuelReserve'))
        report(74, inputs.brakeFluidLow)
        report(164, inputs.washerFluidLow)
        report(166, inputs.coolantLow)
        set('alerts.brakeFluidLow', inputs.brakeFluidLow)
        set('alerts.washerFluidLow', inputs.washerFluidLow)
        set('alerts.coolantLow', inputs.coolantLow)
        const oilLevel = get('engine.oilLevel')
        report(28, oilLevel < 25, oilLevel < 30)
        report(212, running && oilLevel < 8, running && oilLevel < 12)
        set('alerts.oilPressureLow', active.includes(212))

        const coolant = get('engine.coolantTemperature')
        boiling = coolant >= (boiling ? 114 : 118)
        report(39, boiling)
        report(257, !boiling && coolant >= 112, !boiling && coolant >= 108)

        const failedBulbs = get('lights.failedBulbs')
        for (const [name, id] of bulbs) report(id, failedBulbs.includes(name))

        if (!inputs.tyreLeak) leakDriven = 0
        else if (speed > PUNCTURE_MIN_SPEED) leakDriven += dt
        report(63, leakDriven > PUNCTURE_SECONDS)

        const voltage = get('power.batteryVoltage')
        const alternatorDead = inputs.extraFault === 'alternator'
        notCharging = running && voltage < 12.9 ? notCharging + dt : 0
        const uncharged = running && (alternatorDead || notCharging > NOT_CHARGING_SECONDS)
        report(213, uncharged, alternatorDead || voltage < 13.2)
        store('P0620', uncharged)
        flatBattery = terminal === 'on' && !running && voltage < 11.9 ? flatBattery + dt : 0
        report(229, flatBattery > FLAT_BATTERY_SECONDS, voltage < 12.2)

        lowBoost = running && get('engine.boostTarget') - get('engine.boostPressure') > LOW_BOOST_GAP ? lowBoost + dt : 0
        const underboosted = inputs.extraFault === 'boostPressure' || lowBoost > LOW_BOOST_SECONDS
        // The engine keeps its reduced power until the ignition is switched off, even if the pressure comes back.
        report(29, underboosted, true)
        store('4530', underboosted)

        const soot = get('engine.dpfSoot')
        const filterSensorDead = inputs.extraFault === 'dpfSensor'
        report(49, filterSensorDead || soot >= 45, filterSensorDead || soot >= 40)
        store('4D03', filterSensorDead)
        store('480A', soot >= 45)

        report(31, inputs.extraFault === 'egrValve')
        store('40E9', inputs.extraFault === 'egrValve')
        // One dead glow plug lights nothing on the dashboard: only the fault memory tells.
        store('4A64', inputs.extraFault === 'glowPlug')

        const reading = get('trip.odometer')
        const distance = reading - (odometer ?? reading)
        odometer = reading
        // A bigger jump is the odometer being set, not driven.
        if (distance > 0 && distance <= 1) driven += distance
        const frontPads = signals['alerts.serviceBrakeFrontDistance'].default - driven
        set('alerts.serviceOilDistance', signals['alerts.serviceOilDistance'].default - driven)
        set('alerts.serviceBrakeFrontDistance', inputs.brakePadsWorn ? Math.min(0, frontPads) : frontPads)
        set('alerts.serviceBrakeRearDistance', signals['alerts.serviceBrakeRearDistance'].default - driven)
        const padsLeft = Math.min(get('alerts.serviceBrakeFrontDistance'), get('alerts.serviceBrakeRearDistance'))
        set('alerts.brakePadSensor', padsLeft <= 0 ? 'worn' : padsLeft < PADS_FIRST_CONTACT ? 'first' : 'ok')
        report(71, padsLeft <= 0)
        report(281, get('alerts.serviceOilDistance') <= 0)

        set('alerts.tyrePressure', active.includes(63))
        set('alerts.seatbelt', active.includes(46))
        set('alerts.checkControl', shown)
        set('alerts.faultCodes', codes)
      },
    }
  },
})
