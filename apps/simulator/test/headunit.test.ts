import { afterEach, expect, test } from 'bun:test'
import type { DeviceMessage, DeviceState, Position } from '@e90/protocol'
import { Engine, STEP_SECONDS } from '../src/engine/engine'
import { systems } from '../src/engine/systems'
import { DeviceFeed } from '../src/headunit/feed'
import { HeadUnit } from '../src/headunit/head-unit'
import loop from '../src/headunit/loop.json'
import { metresBetween, moved, Track, type Point } from '../src/headunit/track'
import type { PanelMessage } from '../src/server/control'
import { startServer } from '../src/server/server'

let stop = () => {}
afterEach(() => stop())

function bench() {
  const engine = new Engine(systems)
  const headUnit = new HeadUnit()
  const run = (seconds: number) => {
    for (let i = 0; i < seconds / STEP_SECONDS; i++) {
      engine.step()
      headUnit.step(STEP_SECONDS, engine)
    }
  }
  const drive = (kmh: number) => engine.force('drive.speed', kmh)
  return { engine, headUnit, run, drive }
}
const pointOf = ({ position }: DeviceState): Point => [position!.longitude, position!.latitude]
const ok = { ok: true } as const

test('the car moves along the loop at its real speed, and stands still when stopped', () => {
  const { headUnit, run, drive } = bench()
  const paris = new Track(loop.points as Point[], true)
  const start = paris.nearest(pointOf(headUnit.state))
  const parked = headUnit.state.position
  run(5)
  expect(headUnit.state.position).toBe(parked)

  drive(72)
  run(10)
  const { along, distance } = paris.nearest(pointOf(headUnit.state))
  expect(Math.abs(along - start.along - 200)).toBeLessThan(12)
  expect(distance).toBeLessThan(10)
  expect(headUnit.state.position!.speed).toBeCloseTo(20)
})

test('a given road is followed to its end, then the car finds its way back to the loop', () => {
  const { headUnit, run, drive } = bench()
  const start = pointOf(headUnit.state)
  const corner = moved(start, 0, 300)
  const end = moved(corner, 200, 0)
  expect(headUnit.command('position.followRoute', { points: [start, corner, end] })).toEqual(ok)
  drive(72)
  run(20)
  expect(headUnit.state.position!.heading).toBeCloseTo(90, 0)
  run(20)
  expect(metresBetween(pointOf(headUnit.state), end)).toBeLessThan(10)
  expect(headUnit.state.position!.speed).toBe(0)

  headUnit.command('position.followRoute', { points: null })
  const paris = new Track(loop.points as Point[], true)
  run(60)
  expect(paris.nearest(pointOf(headUnit.state)).distance).toBeLessThan(10)
  expect(headUnit.state.position!.speed).toBeCloseTo(20)
})

test('a road that comes back along itself is joined on its first passage', () => {
  const start: Point = [2.3, 48.8]
  const far = moved(start, 1000, 0)
  const track = new Track([start, far, moved(start, 0, 3)])
  expect(track.nearest(moved(start, 0, 3), 150).along).toBeLessThan(1)
})

test('without satellites the position goes on, less and less sure', () => {
  const { headUnit, run, drive } = bench()
  drive(72)
  run(5)
  const before = headUnit.state.position!
  headUnit.act({ do: 'satellites', visible: false })
  run(30)
  const tunnel = headUnit.state.position!
  expect(tunnel.source).toBe('estimated')
  expect(tunnel.accuracy).toBeGreaterThan(before.accuracy + 10)
  headUnit.act({ do: 'satellites', visible: true })
  expect(headUnit.state.position!.source).toBe('satellites')
  expect(headUnit.state.position!.accuracy).toBeLessThan(10)
})

test('music goes on to the next song, and previous starts over before going back', () => {
  const { headUnit, run } = bench()
  const media = () => headUnit.state.media!
  const first = media()
  headUnit.command('media.play', {})
  headUnit.command('media.seek', { elapsed: first.duration! - 1 })
  run(5)
  const second = media()
  expect(second.title).not.toBe(first.title)
  expect(second.elapsed).toBeCloseTo(4, 0)

  headUnit.command('media.previous', {})
  expect(media()).toMatchObject({ title: second.title, elapsed: 0, playing: true })
  headUnit.command('media.previous', {})
  expect(media().title).toBe(first.title)

  headUnit.act({ do: 'phone', event: 'disconnect' })
  expect(headUnit.state.media).toBeNull()
  expect(headUnit.command('media.play', {}).ok).toBe(false)
  headUnit.act({ do: 'phone', event: 'connect' })
  expect(media()).toMatchObject({ title: first.title, playing: true })
  headUnit.act({ do: 'media', press: 'stop' })
  expect(headUnit.state.media).toBeNull()
})

test('a playing song is told again only when it is not where the screen counts it', () => {
  const { headUnit, run } = bench()
  const feed = new DeviceFeed()
  headUnit.command('media.play', {})
  expect(Object.keys(feed.next(headUnit.state, 0)!)).toHaveLength(8)
  run(10)
  expect(feed.next(headUnit.state, 10)).toBeNull()
  // The simulation is paused: the screen went on counting alone.
  expect(feed.next(headUnit.state, 12)?.media?.elapsed).toBeCloseTo(10)
  headUnit.command('media.seek', { elapsed: 60 })
  expect(feed.next(headUnit.state, 12)?.media?.elapsed).toBeCloseTo(60)
})

test('the music stops when the car falls asleep', () => {
  const { engine, headUnit, run } = bench()
  engine.setInput('power.key', 'on')
  run(1)
  headUnit.command('media.play', {})
  engine.setInput('power.key', 'out')
  run(10)
  expect(headUnit.state.media!.playing).toBe(true)
  while (engine.get('power.awake')) run(1)
  expect(headUnit.state.media!.playing).toBe(false)
})

test('the display outlives the car by ten seconds and wakes with it', () => {
  const { engine, headUnit, run } = bench()
  const lit = () => headUnit.state.display!.on
  run(60)
  expect(lit()).toBe(true)
  engine.setInput('power.key', 'on')
  run(1)
  headUnit.command('display.turn', { on: false })
  run(1)
  expect(lit()).toBe(false)
  headUnit.act({ do: 'power', on: true })
  expect(lit()).toBe(true)

  engine.setInput('power.key', 'out')
  while (engine.get('power.awake')) run(1)
  run(8)
  expect(lit()).toBe(true)
  run(3)
  expect(lit()).toBe(false)
  engine.setInput('power.key', 'on')
  run(1)
  expect(lit()).toBe(true)
})

test('a phone found nearby is paired after comparing the code, and takes over', () => {
  const { headUnit, run } = bench()
  const bluetooth = () => headUnit.state.bluetooth!
  headUnit.command('bluetooth.search', {})
  run(10)
  expect(bluetooth().searching).toBe(false)
  const [phone] = bluetooth().found
  headUnit.command('bluetooth.pair', { id: phone!.id })
  expect(bluetooth().pairing!.code).toMatch(/^\d{6}$/)
  headUnit.command('bluetooth.answerPairing', { accept: true })
  expect(bluetooth().pairing).toBeNull()
  expect(bluetooth().devices.filter(({ kind, connected }) => kind === 'phone' && connected).map(({ id }) => id)).toEqual([phone!.id])
  expect(headUnit.state.media!.source.name).toBe(phone!.name)
})

test('CarPlay and Android Auto follow the phone, and close when another one takes over', () => {
  const { headUnit } = bench()
  const projection = () => headUnit.state.projection
  expect(projection()).toEqual({ available: 'carplay', open: false })
  expect(headUnit.command('projection.open', {})).toEqual(ok)
  expect(projection()!.open).toBe(true)

  headUnit.act({ do: 'phone', event: 'connect', which: 'android' })
  expect(projection()).toEqual({ available: 'androidAuto', open: false })
  headUnit.act({ do: 'phone', event: 'connect', which: 'basic' })
  expect(projection()).toEqual({ available: null, open: false })
  expect(headUnit.command('projection.open', {}).ok).toBe(false)
  // It plays music all the same.
  expect(headUnit.state.media).not.toBeNull()
})

test('a car put on a road looks along it, then follows it', () => {
  const { headUnit, run, drive } = bench()
  const start: Point = [2.1, 48.7]
  headUnit.act({ do: 'moveTo', longitude: start[0], latitude: start[1], road: [start, moved(start, 800, 0)] })
  expect(headUnit.state.position!.heading).toBeCloseTo(90, 0)
  drive(72)
  run(20)
  expect(metresBetween(pointOf(headUnit.state), moved(start, 400, 0))).toBeLessThan(15)
})

test('a wrong Wi-Fi password is refused with a reason to show', () => {
  const { headUnit } = bench()
  const connected = () => headUnit.state.wifi!.networks.find(network => network.connected)?.name
  const before = connected()
  expect(headUnit.command('wifi.connect', { name: 'SFR_B1C8', password: 'motdepasse' })).toEqual({
    ok: false,
    reason: 'unavailable',
    detail: 'Mot de passe incorrect',
  })
  expect(connected()).toBe(before)
  expect(headUnit.command('wifi.connect', { name: 'Livebox-7A3C', password: 'motdepasse' })).toEqual(ok)
  expect(connected()).toBe('Livebox-7A3C')
})

test('/device greets, tells everything, then obeys, even when the box of the car is offline', async () => {
  const server = startServer(0, {})
  stop = () => void server.stop()
  const panel = new WebSocket(`ws://localhost:${server.port}/control`)
  await new Promise(resolve => (panel.onmessage = resolve))
  const send = (message: PanelMessage) => panel.send(JSON.stringify(message))
  send({ type: 'link', faults: { offline: true, latencyMs: 0, missing: [] } })

  const screen = new WebSocket(`ws://localhost:${server.port}/device`)
  const seen: DeviceMessage[] = []
  let check = () => {}
  screen.onmessage = ({ data }) => {
    seen.push(JSON.parse(data))
    check()
  }
  const until = (done: () => boolean) =>
    new Promise<void>(resolve => {
      check = () => done() && resolve()
      check()
    })
  await until(() => seen.length >= 2)
  expect(seen[0]).toMatchObject({ type: 'hello', name: 'Poste simulé' })
  expect(seen[1]!.type === 'state' && Object.keys(seen[1]!.state).sort()).toEqual(['bluetooth', 'display', 'media', 'position', 'projection', 'rearCamera', 'system', 'wifi'])

  screen.send(JSON.stringify({ type: 'ping', id: 1 }))
  screen.send(JSON.stringify({ type: 'command', id: 2, name: 'media.play', args: {} }))
  const playing = () => seen.some(message => message.type === 'state' && message.state.media?.playing)
  await until(() => seen.filter(({ type }) => type === 'result').length === 2 && playing())
  expect(seen.filter(({ type }) => type === 'result')).toEqual([
    { type: 'result', id: 1, result: ok },
    { type: 'result', id: 2, result: ok },
  ])

  send({ type: 'force', key: 'drive.speed', value: 90 })
  const positions = () => seen.flatMap(message => (message.type === 'state' && message.state.position ? [message.state.position] : []))
  await until(() => positions().length >= 4)
  const [first, last] = [positions()[0]!, positions().at(-1)!]
  const at = ({ longitude, latitude }: Position): Point => [longitude, latitude]
  expect(metresBetween(at(first), at(last))).toBeGreaterThan(5)
})
