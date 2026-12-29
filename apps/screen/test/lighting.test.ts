import { expect, test } from 'bun:test'
import { createLighting, type KeyInput, type Light } from '../src/stage/lighting'

const SILENT: KeyInput = { terminal: null, running: false, awake: null, locked: null }
const ASLEEP: KeyInput = { ...SILENT, awake: false }
const CLOSED: KeyInput = { terminal: 'off', running: false, awake: true, locked: true }
const UNLOCKED: KeyInput = { ...CLOSED, locked: false }
const KEY_IN: KeyInput = { ...UNLOCKED, terminal: 'keyIn' }
const IGNITION: KeyInput = { ...UNLOCKED, terminal: 'on' }

/** A page just loaded. The function returned gives it a state of the car, lets time pass, and tells what the screen has done. */
function load() {
  const lighting = createLighting()
  let now = 100
  return (input: KeyInput, seconds = 0) => {
    const end = now + seconds
    let { light, again } = lighting.update(input, now)
    const seen: Light[] = [light]
    while (again !== null && now + again <= end) {
      now += again
      ;({ light, again } = lighting.update(input, now))
      if (light !== seen.at(-1)) seen.push(light)
    }
    now = end
    return seen.join(' ')
  }
}

test('nothing shows before the ignition, whatever the doors and the key do', () => {
  const after = load()
  expect(after(ASLEEP, 60)).toBe('dark')
  expect(after(CLOSED, 60)).toBe('dark')
  expect(after(UNLOCKED, 60)).toBe('dark')
  expect(after(KEY_IN, 60)).toBe('dark')
  expect(after({ ...KEY_IN, terminal: 'accessory' }, 60)).toBe('dark')
  expect(after(IGNITION)).toBe('lit')
})

test('a page loaded on the road lights up at once', () => {
  expect(load()(IGNITION)).toBe('lit')
  expect(load()({ ...IGNITION, terminal: 'cranking' })).toBe('lit')
  expect(load()({ ...SILENT, running: true })).toBe('lit')
})

test('the screen stays for as long as the key is in, then ten seconds, and fades', () => {
  const after = load()
  after(IGNITION, 60)
  expect(after(KEY_IN, 3600)).toBe('lit')
  expect(after(IGNITION, 60)).toBe('lit')
  expect(after(UNLOCKED, 9)).toBe('lit')
  expect(after(UNLOCKED, 60)).toBe('lit fading dark')
  expect(after(KEY_IN, 60)).toBe('dark')
  expect(after(IGNITION)).toBe('lit')
})

test('the key put back in time keeps the screen on', () => {
  const after = load()
  after(IGNITION)
  expect(after(UNLOCKED, 10.5)).toBe('lit fading')
  expect(after(KEY_IN, 60)).toBe('lit')
  expect(after(UNLOCKED, 9)).toBe('lit')
})

test('locked or asleep, the car leaves a black screen at once', () => {
  const locked = load()
  locked(IGNITION)
  locked(UNLOCKED, 3)
  expect(locked(CLOSED)).toBe('dark')
  const asleep = load()
  asleep(IGNITION)
  asleep(UNLOCKED, 3)
  expect(asleep(ASLEEP)).toBe('dark')
})

test('doors that locked themselves on the road do not take the ten seconds away', () => {
  const after = load()
  after({ ...IGNITION, locked: true }, 60)
  expect(after(CLOSED, 9)).toBe('lit')
})

test('a lost link changes nothing, but does not stop the ten seconds either', () => {
  const after = load()
  after(IGNITION)
  expect(after(SILENT, 3600)).toBe('lit')
  after(UNLOCKED, 3)
  expect(after(SILENT, 60)).toBe('lit fading dark')
  expect(after(SILENT, 3600)).toBe('dark')
})

test('a car silent from the very start lights up after five seconds, to say so', () => {
  const after = load()
  expect(after(SILENT, 4)).toBe('dark')
  expect(after(SILENT, 60)).toBe('dark lit')
  expect(after(CLOSED, 60)).toBe('lit fading dark')
  expect(load()({ ...SILENT, awake: true }, 60)).toBe('dark lit')
  const known = load()
  known(ASLEEP)
  expect(known(SILENT, 3600)).toBe('dark')
})
