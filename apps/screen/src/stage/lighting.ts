import type { SignalValue } from '@e90/protocol'

/** dark: a black screen. fading: on its way there. */
export type Light = 'dark' | 'lit' | 'fading'

/** What the car says of its key. null: it is not saying. */
export type KeyInput = { terminal: SignalValue<'power.terminal'> | null; running: boolean; awake: boolean | null; locked: boolean | null }

/** Seconds after the key is out: time to say what was left open. */
const LINGER = 10
export const FADE = 1
/** Seconds without knowing the ignition, from the very start: better a screen that says so than none. */
const SILENCE = 5

/**
 * The screen lives with the ignition: many head units wake up with the car, long before.
 * Give `update` each change, and call it again after `again` seconds: nothing has to run meanwhile. `now` in seconds.
 */
export function createLighting() {
  let light: Light = 'dark'
  /** The last ones known: what is no longer said has not changed. */
  let terminal: KeyInput['terminal'] = null
  let locked: KeyInput['locked'] = null
  let heard = false
  let silentSince: number | null = null
  let outSince: number | null = null

  function lightUnknown(now: number) {
    silentSince ??= now
    return now - silentSince < SILENCE ? 'dark' : 'lit'
  }

  function lightWithoutKey(now: number) {
    outSince ??= now
    const gone = now - outSince
    return gone < LINGER ? 'lit' : gone < LINGER + FADE ? 'fading' : 'dark'
  }

  function next(input: KeyInput, now: number): Light {
    const lockedNow = input.locked === true && locked === false
    terminal = input.terminal ?? terminal
    locked = input.locked ?? locked
    const waiting = terminal === null && (input.awake === true || !heard)
    heard ||= input.terminal !== null || input.awake !== null
    if (!waiting) silentSince = null

    const ignition = input.terminal === 'on' || input.terminal === 'cranking' || input.running
    if (ignition || terminal !== 'off') outSince = null
    if (ignition) return 'lit'
    if (input.awake === false) return 'dark'
    if (light === 'dark') return waiting ? lightUnknown(now) : 'dark'
    if (terminal !== 'off') return 'lit'
    return lockedNow ? 'dark' : lightWithoutKey(now)
  }

  return {
    update(input: KeyInput, now: number): { light: Light; again: number | null } {
      light = next(input, now)
      if (light === 'dark') return { light, again: silentSince === null ? null : silentSince + SILENCE - now }
      if (outSince === null) return { light, again: null }
      return { light, again: outSince + LINGER + (light === 'fading' ? FADE : 0) - now }
    },
  }
}
