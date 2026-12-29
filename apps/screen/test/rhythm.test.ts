import { expect, test } from 'bun:test'
import { createRhythm } from '../src/map/rhythm'

/** Draws for `seconds` on a 60 Hz display, and tells the frames that passed between two pictures. `misses`: frames lost by each picture. */
function run(rhythm: ReturnType<typeof createRhythm>, moved: (frames: number) => number, seconds: number, misses = 0, after = 0) {
  const gaps: number[] = []
  let drawn = after * 60
  for (let frame = drawn + 1; frame < (after + seconds) * 60; frame++) {
    if (!rhythm.due((frame * 1000) / 60, moved(frame - drawn))) continue
    gaps.push(frame - drawn)
    drawn = frame
    frame += misses
  }
  return gaps.slice(1)
}

test('following the car, one frame in two, without exception', () => {
  expect(new Set(run(createRhythm(), frames => frames * 0.4, 5))).toEqual(new Set([2]))
})

test('a turn gets every frame, unless the display cannot follow: then an even one in two', () => {
  const turn = (frames: number) => frames * 12
  expect(new Set(run(createRhythm(), turn, 2))).toEqual(new Set([1]))
  const slow = createRhythm()
  run(slow, turn, 1, 1)
  expect(new Set(run(slow, turn, 0.4, 0, 1))).toEqual(new Set([2]))
})

test('a still map is not drawn again', () => {
  expect(run(createRhythm(), () => 0, 5)).toBeEmpty()
})
