import type { SignalValue } from '@e90/protocol'
import { watch } from 'vue'
import { useSignal } from '../car'

export type WheelButton = Exclude<SignalValue<'controls.wheelButton'>, 'none'>
export type ConsoleButton = 1 | 2 | 3 | 4 | 5 | 6

/** A press the car stops reporting before its end (link lost) gets no release: nobody knows how it ended. */
export type ButtonEvent<B> = { type: 'press'; button: B } | { type: 'release'; button: B; heldMs: number }
export type ButtonHandler<B> = (event: ButtonEvent<B>) => void

/** `held` gives the button being held, 'none', or null when unknown. */
function watchButton<B extends string | number>(held: () => B | 'none' | null, handler: ButtonHandler<B>) {
  let press: { button: B; at: number } | null = null

  function change(now: B | 'none' | null, before: B | 'none' | null) {
    const ended = press
    const at = performance.now()
    // Coming from unknown, the button may have been held for long: not a press.
    press = now === null || now === 'none' || before === null ? null : { button: now as B, at }
    if (ended && now !== null) handler({ type: 'release', button: ended.button, heldMs: at - ended.at })
    if (press) handler({ type: 'press', button: press.button })
  }

  // Sync: a press and its release, or a link loss and its return, may land in the same tick.
  watch(held, (now, before) => change(now, before as B | 'none' | null), { flush: 'sync' })
}

/** Listens until the component goes away. */
export function useWheelButton(handler: ButtonHandler<WheelButton>) {
  const button = useSignal('controls.wheelButton')
  watchButton<WheelButton>(() => button.value, handler)
}

/** Listens until the component goes away. Several buttons may be held together: each one has its own press and release. */
export function useConsoleButtons(handler: ButtonHandler<ConsoleButton>) {
  for (const button of [1, 2, 3, 4, 5, 6] as const) {
    const pressed = useSignal(`controls.console${button}`)
    watchButton<ConsoleButton>(() => (pressed.value === null ? null : pressed.value ? button : 'none'), handler)
  }
}
