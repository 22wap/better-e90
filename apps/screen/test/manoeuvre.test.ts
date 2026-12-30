import { expect, test } from 'bun:test'
import { createManoeuvre, type ManoeuvreInput } from '../src/stage/manoeuvre'

function drive() {
  const manoeuvre = createManoeuvre()
  let now = 0
  const after = (seconds: number, input: Partial<ManoeuvreInput>) => {
    const full = { reverse: false, speed: 0, handbrake: false, nearest: Infinity, ...input }
    let view = manoeuvre.update(full, now)
    for (const end = now + seconds; now < end; now += 0.25) view = manoeuvre.update(full, now)
    return view
  }
  return { after, manoeuvre }
}

test('the reverse gear shows everything at once, and a driver going back and forth keeps it', () => {
  const { after } = drive()
  expect(after(0, { reverse: true })).toBe('full')
  expect(after(3, { speed: 4 })).toBe('full')
  expect(after(2, { reverse: true, speed: 2, nearest: 40 })).toBe('full')
  expect(after(30, { nearest: 40 })).toBe('full')
  expect(after(1, { nearest: 40, handbrake: true })).toBeNull()
})

test('parking is over when driving away, or some time after the last reverse with nothing near', () => {
  const { after } = drive()
  after(2, { reverse: true })
  expect(after(1, { speed: 14 })).toBeNull()
  after(2, { reverse: true })
  expect(after(7, { speed: 3 })).toBe('full')
  expect(after(2, { speed: 3 })).toBeNull()
})

test('creeping towards something shows the card, a standstill lets it go', () => {
  const { after } = drive()
  expect(after(2, { speed: 6, nearest: 160 })).toBeNull()
  expect(after(1, { speed: 6, nearest: 90 })).toBe('card')
  expect(after(1, { speed: 6, nearest: 120 })).toBe('card')
  expect(after(6, { nearest: 60 })).toBeNull()
  expect(after(1, { speed: 25, nearest: 60 })).toBeNull()
  expect(after(1, { speed: 6, nearest: null })).toBeNull()
})

test('a card sent away stays away until the car has left what was near', () => {
  const { after, manoeuvre } = drive()
  after(1, { speed: 5, nearest: 70 })
  manoeuvre.close()
  expect(after(2, { speed: 5, nearest: 50 })).toBeNull()
  after(1, { speed: 5, nearest: 200 })
  expect(after(1, { speed: 5, nearest: 70 })).toBe('card')
})

test('in reverse the view cannot be sent away, not even by a lost link', () => {
  const { after, manoeuvre } = drive()
  after(1, { reverse: true, speed: 3 })
  manoeuvre.close()
  expect(after(1, { reverse: true, speed: 3 })).toBe('full')
  expect(after(10, { reverse: null, speed: null, nearest: null })).toBe('full')
})

test('asked for, it shows with the handbrake on and until the car drives off', () => {
  const { after, manoeuvre } = drive()
  manoeuvre.ask()
  expect(after(20, { handbrake: true })).toBe('full')
  expect(after(1, { speed: 15 })).toBeNull()
  expect(after(5, { speed: 5 })).toBeNull()
})
