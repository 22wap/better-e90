import type { AnyValue, SignalValues } from '@e90/protocol'
import type { Send } from './connection'
import { byId, make, press } from './dom'

type Car = { signals: SignalValues; inputs: Record<string, AnyValue> }

/** Litres: under the reserve, and the usual level. */
const LAST_LITRES = 5
const USUAL_LITRES = 38

/** What is wrong with the car when `path` is at `wrong`. */
const states: { label: string; path: string; wrong: boolean }[] = [
  { label: 'Ceinture détachée', path: 'body.beltDriver', wrong: false },
  { label: 'Frein à main serré', path: 'drive.handbrake', wrong: true },
  { label: 'Porte conducteur', path: 'body.doorFrontLeft', wrong: true },
  { label: 'Porte passager', path: 'body.doorFrontRight', wrong: true },
  { label: 'Coffre', path: 'body.boot', wrong: true },
  { label: 'Arrière gauche', path: 'body.doorRearLeft', wrong: true },
  { label: 'Arrière droite', path: 'body.doorRearRight', wrong: true },
  { label: 'Capot', path: 'body.bonnet', wrong: true },
]

/** One switch for each thing the car should complain about, whatever it is doing. */
export function telltales(send: Send) {
  let car: Car | null = null
  const input = (path: string, value: AnyValue) => send({ type: 'input', path, value })

  const toggle = (label: string, isWrong: (car: Car) => boolean, set: (wrong: boolean, car: Car) => void) => {
    const button = make('button', { type: 'button', textContent: label })
    button.addEventListener('click', () => car && set(!isWrong(car), car))
    return { button, isWrong }
  }
  const switches = states.map(({ label, path, wrong }) =>
    toggle(
      label,
      ({ inputs }) => inputs[path] === wrong,
      (goesWrong, { signals }) => {
        // Forcing a door from outside would set the alarm off.
        if (goesWrong && signals['body.lock'] === 'secured') {
          input('body.keyBattery', 'good')
          input('body.remote', 'unlock')
        }
        input(path, goesWrong ? wrong : !wrong)
      },
    ),
  )
  const reserve = toggle(
    'Réserve',
    ({ signals }) => signals['trip.fuelReserve'],
    low => input('trip.startFuel', low ? LAST_LITRES : USUAL_LITRES),
  )
  switches.splice(2, 0, reserve)
  byId('telltales').append(...switches.map(({ button }) => button))

  return {
    update(now: Car) {
      car = now
      for (const { button, isWrong } of switches) press(button, isWrong(now))
    },
  }
}
