import { expect, test } from 'bun:test'
import { bool, num } from '@e90/protocol'
import { Engine } from '../src/engine/engine'
import { defineSystem, type System } from '../src/engine/system'
import { ScenarioPlayer } from '../src/scenario/player'
import { Feed, noFaults } from '../src/server/feed'

const probe = defineSystem({
  name: 'probe',
  label: 'Probe',
  inputs: { speed: num('Speed', { min: 0, max: 500 }), awake: bool('Awake', true) },
  create: () => ({
    step({ inputs, set }) {
      set('drive.speed', inputs.speed)
      set('power.awake', inputs.awake)
    },
    commands: { 'body.openBoot': (_, { set }) => set('body.boot', true) },
  }),
}) as unknown as System

const setup = () => new Engine([probe])

test('a forced signal ignores the simulation until released', () => {
  const engine = setup()
  engine.setInput('probe.speed', 50)
  engine.force('drive.speed', 120)
  engine.step()
  expect(engine.get('drive.speed')).toBe(120)
  engine.release('drive.speed')
  engine.step()
  expect(engine.get('drive.speed')).toBe(50)
})

test('numbers stay inside their range and bad values are refused', () => {
  const engine = setup()
  engine.setInput('probe.speed', 500)
  engine.step()
  expect(engine.get('drive.speed')).toBe(260)
  expect(() => engine.setInput('probe.speed', Number.NaN)).toThrow()
  expect(() => engine.setInput('probe.constructor', 1)).toThrow('unknown input')
  expect(() => engine.force('drive.speed', 'fast')).toThrow()
})

test('a command that is unsafe on the move is refused while rolling', () => {
  const engine = setup()
  engine.setInput('probe.speed', 30)
  engine.step()
  expect(engine.command('body.openBoot', {})).toEqual({ ok: false, reason: 'moving' })
  engine.setInput('probe.speed', 0)
  engine.step()
  expect(engine.command('body.openBoot', {})).toEqual({ ok: true })
  expect(engine.get('body.boot')).toBe(true)
  expect(engine.command('toString', {})).toMatchObject({ reason: 'unknownCommand' })
})

test('the feed sends everything once, then only changes at the rate of each signal', () => {
  const engine = setup()
  engine.step()
  const feed = new Feed()
  expect(feed.next(engine, noFaults(), 0)).toMatchObject({ 'drive.speed': 0, 'body.boot': false })
  expect(feed.next(engine, noFaults(), 1)).toBeNull()
  engine.setInput('probe.speed', 10)
  engine.step()
  expect(feed.next(engine, noFaults(), 2)).toEqual({ 'drive.speed': 10 })
  engine.setInput('probe.speed', 11)
  engine.step()
  expect(feed.next(engine, noFaults(), 2.01)).toBeNull()
  expect(feed.next(engine, noFaults(), 2.11)).toEqual({ 'drive.speed': 11 })
})

test('numbers wait for the common beat and for a change worth telling, a door does not wait', () => {
  const engine = setup()
  const feed = new Feed()
  engine.step()
  feed.next(engine, noFaults(), 0)
  engine.setInput('probe.speed', 10.04)
  engine.step()
  engine.force('body.boot', true)
  engine.force('engine.rpm', 900)
  expect(feed.next(engine, noFaults(), 1.01)).toEqual({ 'drive.speed': 10, 'engine.rpm': 900, 'body.boot': true })
  engine.setInput('probe.speed', 10.01)
  engine.step()
  expect(feed.next(engine, noFaults(), 1.5)).toBeNull()
  engine.force('engine.rpm', 910)
  engine.force('body.boot', false)
  expect(feed.next(engine, noFaults(), 1.55)).toEqual({ 'body.boot': false })
  expect(feed.next(engine, noFaults(), 1.6)).toEqual({ 'engine.rpm': 910 })
})

test('a sleeping car and a missing signal are both sent as null', () => {
  const engine = setup()
  engine.setInput('probe.awake', false)
  engine.step()
  expect(new Feed().next(engine, noFaults(), 0)).toMatchObject({ 'drive.speed': null, 'engine.oilTemperature': null, 'power.awake': false, 'controls.console1': false })
  engine.setInput('probe.awake', true)
  engine.step()
  expect(new Feed().next(engine, { ...noFaults(), missing: ['drive.speed'] }, 0)).toMatchObject({ 'drive.speed': null, 'body.boot': false })
})

test('a scenario ramps inputs, forces signals and gives them back', () => {
  const engine = setup()
  const player = new ScenarioPlayer(engine, {
    run: {
      label: '',
      description: '',
      duration: 4,
      steps: [
        { at: 0, inputs: { 'probe.speed': 100 }, over: 2 },
        { at: 1, force: { 'body.boot': true } },
        { at: 3, release: ['body.boot'] },
      ],
    },
  })
  const runTo = (seconds: number) => {
    while (engine.time < seconds) {
      player.advance()
      engine.step()
    }
  }
  player.play('run')
  runTo(1.5)
  expect(engine.get('drive.speed')).toBeCloseTo(75, -1)
  expect(engine.isForced('body.boot')).toBe(true)
  runTo(3.5)
  expect(engine.get('drive.speed')).toBe(100)
  expect(engine.isForced('body.boot')).toBe(false)
  runTo(4.5)
  expect(player.current).toBeNull()
})
