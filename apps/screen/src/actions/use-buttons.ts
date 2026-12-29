import { onScopeDispose } from 'vue'
import { useCar, useConsoleButtons, useWheelButton, type WheelButton } from '../car'
import { useDisplay } from '../device'
import { usePreferences, type ButtonAction, type ButtonName } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { useActions } from './use-actions'

const LONG_PRESS_MS = 800
/** The others belong to the car. */
const wheelButtons: Partial<Record<WheelButton, ButtonName>> = { next: 'wheelNext', previous: 'wheelPrevious', phone: 'wheelPhone', voice: 'wheelVoice' }

const music = new Set<ButtonAction['do']>(['playPause', 'nextTrack', 'previousTrack'])

/** Takes the buttons instead of their actions: the page where they are chosen. */
let taker: ((button: ButtonName) => void) | null = null

/** Until the component goes away, a press is told to `handler` and does nothing else. */
export function useButtonCapture(handler: (button: ButtonName) => void) {
  taker = handler
  onScopeDispose(() => {
    if (taker === handler) taker = null
  })
}

/** Listens to the buttons of the console and of the steering wheel. Use it once. */
export function useButtons() {
  const { status } = useCar()
  const { on: lit, turn } = useDisplay()
  const { phase } = useStage()
  const { act } = useActions()
  const preferences = usePreferences()

  let holding: ReturnType<typeof setTimeout> | undefined
  onScopeDispose(() => clearTimeout(holding))

  function endOfWait() {
    holding = undefined
    // A link lost under the finger never says when the button was let go.
    if (status.value === 'online') turn(false)
  }

  useConsoleButtons(({ type, button }) => {
    // The fifth is the car's own stop-start button.
    if (button === 5) return
    if (!lit.value) {
      if (type === 'press') turn(true)
      return
    }
    // Black because the ignition is off: nothing opens in the dark.
    if (phase.value === 'off') return
    if (taker) {
      if (type === 'press') taker(`console${button}`)
      return
    }
    if (button !== 1) {
      if (type === 'press') act(preferences.buttons[`console${button}`])
    } else if (type === 'press') {
      holding = setTimeout(endOfWait, LONG_PRESS_MS)
    } else if (holding) {
      clearTimeout(holding)
      holding = undefined
      act(preferences.buttons.console1)
    }
  })

  useWheelButton(({ type, button }) => {
    const name = wheelButtons[button]
    if (type !== 'press' || !name) return
    if (taker) return taker(name)
    const action = preferences.buttons[name]
    // The music needs no eyes. The rest would happen in the dark: like the buttons of the console, it first lights what can be lit.
    if (phase.value !== 'off' || music.has(action.do)) act(action)
    else if (!lit.value) void turn(true)
  })
}
