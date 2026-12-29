import { num, oneOf, text } from '@e90/protocol'
import { approach, defineSystem } from '../system'

/** Seconds the body bus stays awake after the last activity. */
const SLEEP_AFTER = 30
const CRANK_SECONDS = 0.9
const ALTERNATOR_AMPS = 150

export const power = defineSystem({
  name: 'power',
  label: 'Contact et batterie',
  inputs: {
    key: oneOf('Clé', ['out', 'inserted', 'accessory', 'on', 'start']),
    startAt: text('Date et heure au départ', '2026-01-15T08:30:00'),
    batteryHealth: num('Santé de la batterie', { unit: '%', min: 0, max: 100, default: 90 }),
  },
  create(mechanics) {
    let cranking = 0
    let idle = SLEEP_AFTER
    return {
      step({ dt, time, get, set, inputs, setInput }) {
        const running = get('engine.state') === 'running'
        const charging = running && !mechanics.alternatorDead

        cranking = inputs.key === 'start' ? cranking + dt : 0
        if (cranking > CRANK_SECONDS && running) setInput('key', 'on')
        const terminal = ({ out: 'off', inserted: 'keyIn', accessory: 'accessory', on: 'on', start: 'cranking' } as const)[inputs.key]
        set('power.terminal', terminal)

        const active =
          terminal !== 'off' ||
          get('body.remoteButton') !== 'none' ||
          get('body.doorFrontLeft') ||
          get('body.doorFrontRight') ||
          get('body.doorRearLeft') ||
          get('body.doorRearRight') ||
          get('body.boot') ||
          get('body.bonnet') ||
          get('body.alarm') === 'triggered' ||
          get('climate.on') ||
          get('lights.indicator') !== 'off'
        idle = active ? 0 : idle + dt
        set('power.awake', idle < SLEEP_AFTER)

        const load = terminal === 'off' ? 1 : 12 + get('climate.fan') * 3 + (get('lights.lowBeam') ? 10 : 0) + (get('climate.defrostRear') ? 15 : 0)
        const rest = 11.6 + (inputs.batteryHealth / 100) * 1.1
        const voltage = terminal === 'cranking' && !running ? rest - 2.2 : charging ? 14.2 - load * 0.004 : rest - load * 0.008
        set('power.batteryVoltage', approach(get('power.batteryVoltage'), voltage, 0.3, dt))
        set('power.batteryCurrent', terminal === 'cranking' && !running ? -190 : charging ? 12 - load * 0.1 : -load)
        const alternator = charging ? load + 20 : 0
        set('power.alternatorCurrent', alternator)
        set('power.alternatorLoad', (alternator / ALTERNATOR_AMPS) * 100)
        set('power.keyNumber', terminal === 'off' ? 0 : 1)
        set('power.batteryTemperature', approach(get('power.batteryTemperature'), get('environment.outsideTemperature') + (running ? 12 : 0), 1800, dt))

        const start = Date.parse(`${inputs.startAt}Z`)
        if (!Number.isNaN(start)) set('power.clock', new Date(start + time * 1000).toISOString().slice(0, 19))
      },
    }
  },
})
