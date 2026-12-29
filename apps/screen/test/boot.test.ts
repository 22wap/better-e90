import { expect, test } from 'bun:test'
import { bootFrame } from '../src/stage/boot'

const frames = Array.from({ length: 600 }, (_, i) => bootFrame(i / 100))

test('the camera stays on the badge for as long as the flat logo shows', () => {
  for (const frame of frames) if (frame.logo > 0.1 && frame.car > 0) expect(frame.badge).toBeGreaterThan(0.999)
})

test('there is always something to look at once the logo has come in', () => {
  for (const frame of frames.slice(100)) expect(Math.max(frame.logo, frame.car)).toBeGreaterThan(0.9)
})

test('nothing jumps from one image to the next, and the end is the parked place', () => {
  for (let i = 1; i < frames.length; i++)
    for (const key of ['logo', 'badge', 'car', 'settle'] as const)
      expect(Math.abs(frames[i]![key] - frames[i - 1]![key])).toBeLessThan(0.05)
  const end = frames.find(frame => frame.done)!
  expect(end).toMatchObject({ logo: 0, badge: 0, car: 1, settle: 1, revealed: true })
})
