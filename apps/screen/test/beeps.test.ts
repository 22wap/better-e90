import { expect, test } from 'bun:test'
import { BEEP, createBeat } from '../src/parking/beeper'
import { createBeeps, type Beep, type BeepInput } from '../src/parking/beeps'

const CLEAR = [Infinity, Infinity, Infinity, Infinity]
const wall = (distance: number) => [distance, distance, distance, distance]

function drive(always: Partial<BeepInput> = {}) {
  const beeps = createBeeps()
  let now = 0
  /** Ten times per second, as the car speaks. `input` is given the seconds gone by. */
  return (seconds: number, input: Partial<BeepInput> | ((time: number) => Partial<BeepInput>)) => {
    const heard: (Beep | null)[] = []
    for (let i = 0; i < Math.max(1, Math.round(seconds * 10)); i++, now += 0.1) {
      const given = typeof input === 'function' ? input(i / 10) : input
      heard.push(beeps.update({ rear: CLEAR, front: CLEAR, backwards: false, speed: 0, handbrake: false, ignition: true, view: 'full', ...always, ...given }, now).beep)
    }
    return heard
  }
}
const reversing = { backwards: true, speed: 2 }

test('the nearer the faster, from 150 cm down to one tone at 30', () => {
  const heard = drive(reversing)(15, time => ({ rear: wall(170 - time * 10) }))
  const at = (distance: number) => heard[170 - distance]
  expect(at(151)).toBeNull()
  expect(at(150)).toEqual({ end: 'rear', period: 0.9, pan: 0 })
  const periods = heard.filter(beep => beep !== null).map(beep => beep.period)
  expect(periods).toEqual(periods.toSorted((a, b) => b - a))
  expect(at(31)!.period).toBeGreaterThan(BEEP)
  expect(at(30)!.period).toBe(0)
})

test('the sound comes from the side of the obstacle', () => {
  const pan = (rear: number[]) => drive(reversing)(0, { rear })[0]!.pan
  expect(pan([60, 110, Infinity, Infinity])).toBeLessThan(-0.5)
  expect(pan([Infinity, Infinity, 110, 60])).toBeGreaterThan(0.5)
})

test('what moves away stops, even very near, and is heard again as soon as it comes back', () => {
  const listen = drive({ speed: 1 })
  expect(listen(1, { front: wall(25) }).at(-1)).toMatchObject({ end: 'front', period: 0 })
  expect(listen(1, time => ({ front: wall(25 + time * 10) })).at(-1)).toBeNull()
  expect(listen(1, { front: wall(34) }).at(-1)).toBeNull()
  expect(listen(0, { front: wall(29) })[0]).toMatchObject({ period: 0 })
})

test('a sensor that hesitates neither stops nor starts anything', () => {
  const listen = drive({ backwards: true })
  expect(listen(2, time => ({ speed: 1, rear: wall(60 + (time * 10) % 3) })).every(beep => beep !== null)).toBe(true)
  listen(4, { rear: wall(61) })
  expect(listen(2, time => ({ rear: wall(60 + (time * 10) % 3) })).every(beep => beep === null)).toBe(true)
})

test('standing still the driver knows after 3 s, until something comes nearer', () => {
  const beeps = createBeeps()
  const input: BeepInput = { rear: wall(40), front: CLEAR, backwards: true, speed: 1, handbrake: false, ignition: true, view: 'full' }
  expect(beeps.update(input, 0).again).toBeNull()
  // It stops after a long time with nothing new to say.
  expect(beeps.update({ ...input, speed: 0 }, 10).again).toBeCloseTo(3)
  expect(beeps.update({ ...input, speed: 0 }, 12.9).beep).not.toBeNull()
  expect(beeps.update({ ...input, speed: 0 }, 13)).toEqual({ beep: null, again: null })
  expect(beeps.update({ ...input, speed: 0, rear: [40, 40, 40, 34] }, 20).beep).toMatchObject({ end: 'rear' })
})

test('engaging reverse tells what is behind, though the car has long been still', () => {
  const listen = drive()
  expect(listen(10, { rear: wall(60) }).every(beep => beep === null)).toBe(true)
  expect(listen(0, { rear: wall(60), backwards: true })[0]).toMatchObject({ end: 'rear' })
})

test('silent with the handbrake, without ignition and with nothing shown', () => {
  for (const reason of [{ handbrake: true }, { ignition: false }, { view: null }]) expect(drive({ ...reversing, ...reason })(0, { rear: wall(40) })).toEqual([null])
  expect(drive({ ...reversing, handbrake: null, ignition: null })(0, { rear: wall(40) })[0]).not.toBeNull()
})

test('a traffic jam beeps only from 50 cm, and not for the car behind when moving off', () => {
  const listen = drive({ view: 'card' })
  expect(listen(4, time => ({ speed: 2, front: wall(100 - time * 10) })).every(beep => beep === null)).toBe(true)
  expect(listen(0, { speed: 2, front: wall(50) })[0]).toMatchObject({ end: 'front' })
  listen(10, { front: wall(50), rear: wall(28) })
  expect(listen(2, time => ({ speed: 1, front: wall(50 + time * 30), rear: wall(28 + time * 10) })).filter(beep => beep?.end === 'rear')).toBeEmpty()
})

test('the way the car goes wins, unless the other end is about to touch', () => {
  const listen = drive(reversing)
  expect(listen(0, { rear: wall(90), front: wall(40) })[0]!.end).toBe('rear')
  expect(listen(0, { rear: wall(80), front: [29, 60, 80, Infinity] })[0]).toMatchObject({ end: 'front', period: 0 })
  expect(listen(0, { rear: wall(25), front: [20, 60, 80, Infinity] })[0]!.end).toBe('rear')
})

test('sensors that are not fitted say nothing and hide nothing', () => {
  const none = [null, null, null, null]
  expect(drive(reversing)(1, { rear: none, front: none }).every(beep => beep === null)).toBe(true)
  expect(drive(reversing)(0, { rear: [null, 60, 60, null], front: none })[0]).toEqual({ end: 'rear', period: 0.34, pan: 0 })
})

/** Only what the beat uses. Tells when each recording was to start and stop. */
function fakeContext() {
  const sources: { loopEnd: number; from: number; to: number }[] = []
  const param = { setTargetAtTime() {}, setValueCurveAtTime() {} }
  const node = { connect: (next: unknown) => next, gain: param, pan: param }
  const context = {
    currentTime: 0,
    sampleRate: 48_000,
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createStereoPanner: () => node,
    createGain: () => node,
    createBufferSource() {
      const source = { ...node, loopEnd: 0, from: 0, to: Infinity, start: (at: number) => void (source.from = at), stop: (at = 0) => void (source.to = at) }
      sources.push(source)
      return source
    },
  }
  /** When each beep starts, up to now. */
  const starts = () =>
    sources.flatMap(({ from, to, loopEnd }) => {
      const beats: number[] = []
      for (let at = from; at < Math.min(to, context.currentTime) - 1e-6; at += loopEnd) beats.push(at)
      return beats
    })
  return { context, starts, beat: createBeat(context as unknown as BaseAudioContext, node as unknown as AudioNode) }
}
const beepAt = (period: number): Beep => ({ end: 'rear', period, pan: 0 })

test('a rhythm that changes all the time never beeps twice, nor forgets to', () => {
  const { context, starts, beat } = fakeContext()
  for (let i = 0; i <= 70; i++, context.currentTime += 0.1) beat.play(beepAt(0.9 - i * 0.01))
  const gaps = starts().map((start, i, all) => start - (all[i - 1] ?? NaN)).slice(1)
  expect(gaps.length).toBeGreaterThan(10)
  gaps.forEach((gap, i) => {
    expect(gap).toBeGreaterThan(0.19)
    expect(gap).toBeLessThan(0.91)
    if (i) expect(gap).toBeLessThan(gaps[i - 1]! + 0.02)
  })
})

test('a faster rhythm takes effect at once, without waiting for the slow one', () => {
  const { context, starts, beat } = fakeContext()
  beat.play(beepAt(0.9))
  context.currentTime = 0.5
  beat.play(beepAt(0.2))
  context.currentTime = 0.8
  const beats = starts()
  expect(beats).toHaveLength(3)
  expect(beats[1]).toBeCloseTo(0.53)
  expect(beats[2]).toBeCloseTo(0.73)
})
