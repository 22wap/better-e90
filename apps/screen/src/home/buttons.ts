import { onScopeDispose } from 'vue'
import { useCar, useConsoleButtons, useWheelButton } from '../car'
import { useDisplay, useMedia } from '../device'
import { usePreferences, type ButtonAction } from '../preferences/preferences'
import { useStage } from '../stage/stage'

const LONG_PRESS_MS = 800

/** What the buttons of the console and of the steering wheel do. Use it once. */
export function useButtons() {
  const { status } = useCar()
  const { on: lit, turn } = useDisplay()
  const { toggle, next, previous } = useMedia()
  const { open, goHome } = useStage()
  const { consoleButtons } = usePreferences()

  function act(action: ButtonAction) {
    if (action === 'home') goHome()
    else if (action === 'playPause') toggle()
    else if (action === 'nextTrack') next()
    else if (action === 'previousTrack') previous()
    else if (action === 'screenOff') turn(false)
    else if (action !== 'none') open(action)
  }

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
    if (button !== 1) {
      if (type === 'press') act(consoleButtons[button])
    } else if (type === 'press') {
      holding = setTimeout(endOfWait, LONG_PRESS_MS)
    } else if (holding) {
      clearTimeout(holding)
      holding = undefined
      act(consoleButtons[1])
    }
  })

  useWheelButton(({ type, button }) => {
    if (type !== 'press') return
    if (button === 'next') next()
    if (button === 'previous') previous()
  })
}
