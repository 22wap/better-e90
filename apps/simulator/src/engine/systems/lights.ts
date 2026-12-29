import { bool, num, oneOf } from '@e90/protocol'
import { defineSystem, ramp } from '../system'

const BLINKS_PER_SECOND = 1.5

/** Steering angle that counts as a bend, then as straight again, in degrees. */
const BEND_ANGLE = 45
const STRAIGHT_ANGLE = 15

/** Slowdown that turns the brake lights on without the pedal, then the one that lets them go, in m/s². */
const HARD_SLOWDOWN = 4
const SOFT_SLOWDOWN = 2.5

/** Rain that asks for low beam in automatic mode, then the one that no longer does, in %. */
const HEAVY_RAIN = 60
const LIGHT_RAIN = 40

/** Seconds the interior light stays on by itself. */
const AFTER_UNLOCK = 20
const AFTER_CLOSING = 10

const failedBulbNames = {
  none: [],
  lowBeamLeft: ['Feu de croisement gauche'],
  lowBeamRight: ['Feu de croisement droit'],
  brakeLeft: ['Feu stop gauche'],
  brakeRight: ['Feu stop droit'],
  indicatorFrontLeft: ['Clignotant avant gauche'],
  indicatorRearRight: ['Clignotant arrière droit'],
}

export const lights = defineSystem({
  name: 'lights',
  label: 'Éclairage',
  inputs: {
    switch: oneOf('Commande des feux', ['off', 'parking', 'auto', 'on'], 'auto'),
    highBeam: bool('Feux de route'),
    flash: bool('Appel de phares'),
    fogFront: bool('Antibrouillards avant'),
    fogRear: bool('Antibrouillard arrière'),
    indicatorLever: oneOf('Commande de clignotants', ['off', 'left', 'right']),
    hazardButton: bool('Feux de détresse'),
    interiorButton: oneOf('Plafonnier', ['auto', 'on', 'off']),
    dashDimmer: num("Molette d'éclairage de l'instrumentation", { unit: '%', min: 0, max: 100, default: 100 }),
    failedBulb: oneOf('Ampoule grillée', [
      'none',
      'lowBeamLeft',
      'lowBeamRight',
      'brakeLeft',
      'brakeRight',
      'indicatorFrontLeft',
      'indicatorRearRight',
    ]),
  },
  create() {
    let wet = false
    let automaticLowBeam = false
    let slowing = false
    let blinking = 'off'
    let blink = 0
    let leverSide = 'off'
    let bent = false
    let welcomed = false
    let courtesy = 0
    let rearLamp = false
    let interiorButton = 'auto'
    /** Level asked from the screen, until the driver or a door decides otherwise. */
    let interiorLevel: number | null = null
    return {
      step({ dt, get, set, inputs, setInput }) {
        const ignition = get('power.terminal') === 'on'
        const night = get('environment.night')

        wet = get('environment.rain') >= (wet ? LIGHT_RAIN : HEAVY_RAIN)
        automaticLowBeam = ignition && (night || wet)
        const lowBeam = inputs.switch === 'auto' ? automaticLowBeam : inputs.switch === 'on' && ignition
        // With the ignition off, the low beam position only keeps the parking lights.
        const parking = lowBeam || inputs.switch === 'parking' || inputs.switch === 'on'
        const fogFront = inputs.fogFront && parking && ignition
        set('lights.switch', inputs.switch)
        set('lights.parking', parking)
        set('lights.lowBeam', lowBeam)
        set('lights.highBeam', ignition && (inputs.flash || (inputs.highBeam && lowBeam)))
        set('lights.fogFront', fogFront)
        set('lights.fogRear', inputs.fogRear && (lowBeam || fogFront))
        set('lights.reverse', ignition && get('drive.reverse'))

        set(
          'lights.stalk',
          inputs.flash ? 'flash' : inputs.indicatorLever !== 'off' ? inputs.indicatorLever : inputs.highBeam ? 'high' : 'none',
        )

        const slowdown = get('drive.accelerationLong') * (get('drive.direction') === 'backward' ? 1 : -1)
        slowing = slowdown > (slowing ? SOFT_SLOWDOWN : HARD_SLOWDOWN)
        set('lights.brake', get('drive.brakePressed') || slowing)

        const lever = inputs.indicatorLever
        if (lever !== leverSide) {
          leverSide = lever
          bent = false
        }
        if (lever !== 'off') {
          const angle = get('drive.steeringAngle') * (lever === 'left' ? 1 : -1)
          if (angle > BEND_ANGLE) bent = true
          else if (bent && angle < STRAIGHT_ANGLE) setInput('indicatorLever', 'off')
        }

        const indicator = inputs.hazardButton ? 'hazard' : ignition ? inputs.indicatorLever : 'off'
        const hurried =
          indicator === (inputs.failedBulb === 'indicatorFrontLeft' ? 'left' : inputs.failedBulb === 'indicatorRearRight' ? 'right' : null)
        blink = indicator === blinking ? (blink + dt * BLINKS_PER_SECOND * (hurried ? 2 : 1)) % 1 : 0
        blinking = indicator
        set('lights.indicator', indicator)
        set('lights.indicatorLit', indicator !== 'off' && blink < 0.5)

        const remote = get('body.remoteButton')
        const rearDoorOpen = get('body.doorRearLeft') || get('body.doorRearRight')
        const doorOpen = rearDoorOpen || get('body.doorFrontLeft') || get('body.doorFrontRight')
        if (doorOpen) courtesy = AFTER_CLOSING
        else if (ignition || remote === 'lock') courtesy = 0
        else if (remote === 'unlock') courtesy = AFTER_UNLOCK
        else courtesy = Math.max(0, courtesy - dt)

        const welcome = doorOpen || remote === 'unlock'
        if ((welcome && !welcomed) || inputs.interiorButton !== interiorButton) interiorLevel = null
        welcomed = welcome
        interiorButton = inputs.interiorButton
        // The choice outlives its cause, so that both lamps fade out together.
        if (doorOpen) rearLamp = rearDoorOpen
        else if (interiorButton === 'on' || interiorLevel !== null) rearLamp = false
        else if (courtesy === AFTER_UNLOCK) rearLamp = true
        const interiorOn = interiorButton === 'on' || (interiorButton === 'auto' && courtesy > 0)
        set('lights.interior', ramp(get('lights.interior'), interiorLevel ?? (interiorOn ? 100 : 0), 100, dt))
        set('lights.interiorFront', get('lights.interior') > 0)
        set('lights.interiorRear', rearLamp && get('lights.interior') > 0)

        set('lights.dashDimmer', ramp(get('lights.dashDimmer'), inputs.dashDimmer * (night ? 0.5 : 1), 50, dt))
        set('lights.failedBulbs', failedBulbNames[inputs.failedBulb])
      },
      commands: {
        'lights.setLamp': ({ lamp, on }, { get, setInput }) => {
          if (get(`lights.${lamp}`) === on) return
          switch (lamp) {
            // Back to automatic whenever it gives what is asked, so that the screen never leaves the driver in the dark later.
            case 'parking':
              return setInput('switch', on ? 'parking' : automaticLowBeam ? 'off' : 'auto')
            case 'lowBeam':
              if (on && get('power.terminal') !== 'on') return 'contact coupé'
              return setInput('switch', on === automaticLowBeam ? 'auto' : on ? 'on' : 'parking')
            case 'highBeam':
              if (on && !get('lights.lowBeam')) return 'feux de croisement éteints'
              return setInput('highBeam', on)
            case 'fogFront':
              if (on && get('power.terminal') !== 'on') return 'contact coupé'
              if (on && !get('lights.parking')) return 'feux éteints'
              return setInput('fogFront', on)
            case 'fogRear':
              if (on && !get('lights.lowBeam') && !get('lights.fogFront')) return 'feux éteints'
              return setInput('fogRear', on)
          }
        },
        'lights.setSwitch': ({ position }, { setInput }) => setInput('switch', position),
        'lights.setIndicator': ({ indicator }, { get, setInput }) => {
          if (indicator === 'hazard') return setInput('hazardButton', true)
          if (indicator !== 'off' && get('power.terminal') !== 'on') return 'contact coupé'
          setInput('hazardButton', false)
          setInput('indicatorLever', indicator)
        },
        'lights.setInterior': ({ level }) => {
          interiorLevel = level
        },
      },
    }
  },
})
