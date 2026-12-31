import { afterEach, beforeEach, expect, jest, test } from 'bun:test'
import { createFrameReader } from '../src/parking/mjpeg'
import { supervise, type PictureState, type SourceEvents } from '../src/parking/supervisor'

const bytes = (text: string) => new TextEncoder().encode(text)

function framesOf(type: string, body: string, chunk: number) {
  const read = createFrameReader(type)!
  const frames: string[] = []
  const all = bytes(body)
  for (let at = 0; at < all.length; at += chunk) read(all.slice(at, at + chunk), picture => frames.push(new TextDecoder().decode(picture).trimEnd()))
  return frames
}

test('the pictures of a stream come out whole, however the network cuts it', () => {
  const sized = ['one', 'tw--frame', 'three'].map(text => `--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${text.length}\r\n\r\n${text}\r\n`).join('')
  const unsized = ['one', 'two-', 'three'].map(text => `--frame\r\nContent-Type: image/jpeg\r\n\r\n${text}\r\n`).join('')
  for (const chunk of [1, 7, 1000]) {
    expect(framesOf('multipart/x-mixed-replace; boundary=frame', sized, chunk)).toEqual(['one', 'tw--frame', 'three'])
    // Without its size, the end of a picture is only known when the next one begins.
    expect(framesOf('multipart/x-mixed-replace;boundary="--frame"', unsized, chunk)).toEqual(['one', 'two-'])
  }
  expect(createFrameReader('image/jpeg')).toBeNull()
})

test('a stream longer than what is kept of it goes on', () => {
  const picture = 'x'.repeat(100_000)
  const body = `--f\r\nContent-Length: ${picture.length}\r\n\r\n${picture}\r\n`.repeat(20)
  expect(framesOf('multipart/x-mixed-replace; boundary=f', body, 33_333)).toEqual(Array(20).fill(picture))
})

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

function watched() {
  const states: PictureState[] = []
  /** Every time the camera was opened, and what it can say. */
  const opened: SourceEvents[] = []
  let open = 0
  const end = supervise(
    events => {
      opened.push(events)
      open++
      return () => open--
    },
    state => states.push(state),
  )
  return { states, opened, end, open: () => open }
}

test('a picture that stops is said frozen, then lost, and the camera is opened again', () => {
  const { states, opened, end, open } = watched()
  opened[0]!.frame()
  jest.advanceTimersByTime(750)
  opened[0]!.frame()
  jest.advanceTimersByTime(750)
  expect(states).toEqual(['live'])
  jest.advanceTimersByTime(500)
  expect(states).toEqual(['live', 'frozen'])
  jest.advanceTimersByTime(2000)
  expect(states).toEqual(['live', 'frozen', 'lost'])
  expect(opened.length).toBe(2)
  expect(open()).toBe(1)
  // The one that was closed has nothing to say any more.
  opened[0]!.frame()
  expect(states.at(-1)).toBe('lost')
  opened[1]!.frame()
  expect(states.at(-1)).toBe('live')
  end()
  expect(open()).toBe(0)
  jest.advanceTimersByTime(60_000)
  expect(opened.length).toBe(2)
})

test('a camera that never answers, or refuses, is said lost and tried again', () => {
  const silent = watched()
  jest.advanceTimersByTime(5000)
  expect(silent.states).toEqual(['lost'])
  expect(silent.opened.length).toBe(2)
  silent.end()

  const refusing = watched()
  refusing.opened[0]!.failed()
  expect(refusing.states).toEqual(['lost'])
  expect(refusing.open()).toBe(0)
  jest.advanceTimersByTime(1000)
  expect(refusing.opened.length).toBe(2)
  refusing.end()
})

test('a picture nobody can watch is not called live, and its end is still told', () => {
  const { states, opened, end } = watched()
  opened[0]!.unchecked()
  jest.advanceTimersByTime(60_000)
  expect(states).toEqual(['unchecked'])
  opened[0]!.failed()
  jest.advanceTimersByTime(1000)
  expect(states).toEqual(['unchecked', 'frozen'])
  expect(opened.length).toBe(2)
  end()
})
