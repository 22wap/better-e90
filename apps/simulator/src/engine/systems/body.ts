import { bool, num, oneOf, type SignalValue } from '@e90/protocol'
import { defineSystem, ramp } from '../system'

/** Seconds for a window to travel its full height. */
const WINDOW_SECONDS = 4
const MIRROR_SECONDS = 2.5
const REMOTE_PULSE_SECONDS = 0.4
/** Above this speed the car locks itself, in km/h. */
const AUTO_LOCK_SPEED = 16
const ALARM_ARMING_SECONDS = 3
const SIREN_SECONDS = 30

const openings = ['doorFrontLeft', 'doorFrontRight', 'doorRearLeft', 'doorRearRight', 'boot', 'bonnet'] as const
const DRIVER_DOOR = 1 << openings.indexOf('doorFrontLeft')
const BOOT = 1 << openings.indexOf('boot')

const windows = ['windowFrontLeft', 'windowFrontRight', 'windowRearLeft', 'windowRearRight'] as const
const windowNamed = {
  frontLeft: 'windowFrontLeft',
  frontRight: 'windowFrontRight',
  rearLeft: 'windowRearLeft',
  rearRight: 'windowRearRight',
} as const

const windowTarget = (label: string) => num(label, { unit: '%', min: 0, max: 100 })

export const body = defineSystem({
  name: 'body',
  label: 'Ouvrants',
  inputs: {
    remote: oneOf('Télécommande', ['none', 'unlock', 'lock', 'boot']),
    keyBattery: oneOf('Pile de la clé', ['good', 'low', 'empty']),
    doorFrontLeft: bool('Porte conducteur ouverte'),
    doorFrontRight: bool('Porte passager ouverte'),
    doorRearLeft: bool('Porte arrière gauche ouverte'),
    doorRearRight: bool('Porte arrière droite ouverte'),
    boot: bool('Coffre ouvert'),
    bonnet: bool('Capot ouvert'),
    windowFrontLeft: windowTarget('Vitre conducteur'),
    windowFrontRight: windowTarget('Vitre passager'),
    windowRearLeft: windowTarget('Vitre arrière gauche'),
    windowRearRight: windowTarget('Vitre arrière droite'),
    beltDriver: bool('Ceinture conducteur attachée'),
    beltPassenger: bool('Ceinture passager attachée'),
    passengerSeated: bool('Passager assis'),
    mirrorsFolded: bool('Rétroviseurs rabattus'),
    intrusion: bool('Intrusion dans l’habitacle'),
  },
  create() {
    let lock: SignalValue<'body.lock'> = 'locked'
    let alarm: SignalValue<'body.alarm'> = 'off'
    let alarmTime = 0
    let button: SignalValue<'body.remoteButton'> = 'none'
    let buttonTime = 0
    let keyWasIn = false
    let wereOpen = 0
    /** Opened with the remote: the alarm ignores the boot until it is closed again. */
    let bootReleased = false
    let windowsPowered = false
    let mirrorFold = 0
    const windowOpening = { windowFrontLeft: 0, windowFrontRight: 0, windowRearLeft: 0, windowRearRight: 0 }

    return {
      step({ dt, get, set, inputs, setInput }) {
        const terminal = get('power.terminal')
        const keyIn = terminal !== 'off'

        // A valid key in its slot releases the deadlock, so that nobody stays trapped inside.
        if (keyIn && lock === 'secured') lock = 'locked'
        if (!keyIn && keyWasIn) lock = 'unlocked'
        keyWasIn = keyIn

        set('body.keyBattery', inputs.keyBattery)
        const pressed = inputs.remote
        if (pressed !== 'none') setInput('remote', 'none')
        if (pressed !== 'none' && inputs.keyBattery !== 'empty') {
          button = pressed
          buttonTime = REMOTE_PULSE_SECONDS
          // The car ignores its remotes while a key is in the slot, and never locks the driver out.
          if (!keyIn && pressed === 'unlock') lock = 'unlocked'
          if (!keyIn && pressed === 'lock' && !inputs.doorFrontLeft) lock = 'secured'
          if (!keyIn && pressed === 'boot') {
            bootReleased = true
            setInput('boot', true)
          }
        }
        set('body.remoteButton', button)
        buttonTime -= dt
        if (buttonTime <= 0) button = 'none'

        let areOpen = 0
        for (let i = 0; i < openings.length; i++) {
          const opening = openings[i]!
          if (inputs[opening]) areOpen |= 1 << i
          set(`body.${opening}`, inputs[opening])
        }
        const justOpened = areOpen & ~wereOpen
        wereOpen = areOpen
        if (!inputs.boot) bootReleased = false

        // Pulling the inside handle twice frees that door only.
        if (justOpened & DRIVER_DOOR && lock === 'locked') lock = 'driverOnly'
        if (get('drive.speed') > AUTO_LOCK_SPEED && !inputs.doorFrontLeft && lock !== 'secured') lock = 'locked'
        set('body.lock', lock)

        if (lock !== 'secured') {
          alarm = 'off'
          alarmTime = 0
        } else {
          alarmTime += dt
          const forcedOpen = bootReleased ? justOpened & ~BOOT : justOpened
          if (alarm === 'armed' && (forcedOpen || inputs.intrusion)) {
            alarm = 'triggered'
            alarmTime = 0
          } else if (alarmTime >= (alarm === 'triggered' ? SIREN_SECONDS : ALARM_ARMING_SECONDS)) alarm = 'armed'
        }
        set('body.alarm', alarm)

        if (terminal === 'accessory' || terminal === 'on') windowsPowered = true
        else if (inputs.doorFrontLeft || inputs.doorFrontRight) windowsPowered = false
        for (const window of windows) {
          windowOpening[window] = ramp(windowOpening[window], inputs[window], 100 / WINDOW_SECONDS, dt)
          set(`body.${window}`, windowOpening[window])
        }

        mirrorFold = ramp(mirrorFold, inputs.mirrorsFolded ? 1 : 0, 1 / MIRROR_SECONDS, dt)
        set('body.mirrorsFolded', mirrorFold === 1)

        set('body.beltDriver', inputs.beltDriver)
        set('body.beltPassenger', inputs.beltPassenger)
        set('body.passengerSeated', inputs.passengerSeated)
      },
      commands: {
        'body.moveWindow': ({ window, action }, { setInput }) => {
          if (!windowsPowered) return 'contact coupé'
          const name = windowNamed[window]
          setInput(name, action === 'open' ? 100 : action === 'close' ? 0 : windowOpening[name])
        },
        'body.lock': ({ action }, { inputs }) => {
          if (lock === 'secured') return action === 'lock' ? undefined : 'voiture verrouillée de l’extérieur'
          if (action === 'lock' && (inputs.doorFrontLeft || inputs.doorFrontRight)) return 'une porte avant est ouverte'
          lock = action === 'lock' ? 'locked' : action === 'unlock' || lock === 'unlocked' ? 'unlocked' : 'driverOnly'
        },
        'body.openBoot': (_, { setInput }) => {
          if (lock === 'secured') return 'voiture verrouillée de l’extérieur'
          setInput('boot', true)
        },
        'body.foldMirrors': ({ folded }, { get, setInput }) => {
          const terminal = get('power.terminal')
          if (terminal !== 'accessory' && terminal !== 'on') return 'contact coupé'
          setInput('mirrorsFolded', folded)
        },
      },
    }
  },
})
