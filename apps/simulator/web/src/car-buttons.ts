import type { AnyValue } from '@e90/protocol'
import type { Send } from './connection'
import { byId } from './dom'

/** A click is shorter than what the car can tell: a real finger stays at least this long. */
const SHORTEST_PRESS_MS = 120

/** Calls back when a finger, or the keyboard, comes down on the button and when it leaves. */
function hold(button: HTMLElement, onChange: (down: boolean) => void) {
  let down = false
  let since = 0
  let leaving = 0

  const start = () => {
    if (down) return
    down = true
    since = performance.now()
    clearTimeout(leaving)
    button.classList.add('held')
    onChange(true)
  }
  const end = () => {
    if (!down) return
    down = false
    leaving = window.setTimeout(
      () => {
        button.classList.remove('held')
        onChange(false)
      },
      SHORTEST_PRESS_MS - (performance.now() - since),
    )
  }

  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return
    button.setPointerCapture(event.pointerId)
    start()
  })
  button.addEventListener('lostpointercapture', end)
  button.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    start()
  })
  button.addEventListener('keyup', end)
  button.addEventListener('blur', end)
}

/** The buttons of the steering wheel and of the console, held as long as the finger is on them. */
export function carButtons(send: Send) {
  const wheel = byId<HTMLFieldSetElement>('wheel')
  const asleep = byId('wheelAsleep')
  const input = (path: string, value: AnyValue) => send({ type: 'input', path: `controls.${path}`, value })

  for (const button of wheel.querySelectorAll<HTMLElement>('[data-wheel]'))
    hold(button, down => input('wheelButton', down ? button.dataset.wheel! : 'none'))
  for (const button of byId('console').querySelectorAll<HTMLElement>('[data-console]'))
    hold(button, down => input(`console${button.dataset.console}`, down))

  return {
    /** The buttons of the wheel speak through the car, those of the console through the box. */
    update(carAwake: boolean) {
      wheel.disabled = !carAwake
      asleep.hidden = carAwake
    },
  }
}
