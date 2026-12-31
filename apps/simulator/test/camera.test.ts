import { afterEach, expect, setDefaultTimeout, test } from 'bun:test'
import { Engine } from '../src/engine/engine'
import { systems } from '../src/engine/systems'
import { Camera } from '../src/headunit/camera'
import type { HeadUnitAction, SimulatorMessage } from '../src/server/control'
import { startServer } from '../src/server/server'

/** The first picture waits for its worker to start, which takes long on a busy machine. */
setDefaultTimeout(30_000)

let stop = () => {}
afterEach(() => stop())

/** Reads a multipart stream as strictly as it is written. */
function partsOf(response: Response) {
  const reader = response.body!.getReader()
  let held = Buffer.alloc(0)
  let ended = false
  async function atLeast(length: number) {
    while (held.length < length && !ended) {
      const { value, done } = await reader.read()
      if (done) ended = true
      else held = Buffer.concat([held, value])
    }
  }
  async function take(length: number) {
    await atLeast(length)
    const taken = held.subarray(0, length)
    held = held.subarray(length)
    return taken
  }
  return {
    /** The picture of the next part, null once the closing boundary has come. */
    async next() {
      expect(String(await take(7))).toBe('--frame')
      if (String(await take(2)) === '--') {
        await atLeast(Infinity)
        expect(String(held)).toBe('\r\n')
        return null
      }
      let head = ''
      while (!head.endsWith('\r\n\r\n')) head += String(await take(1))
      const headers = new Headers(head.trim().split('\r\n').map(line => line.split(': ') as [string, string]))
      expect(headers.get('content-type')).toBe('image/jpeg')
      const jpeg = await take(Number(headers.get('content-length')))
      expect(String(await take(2))).toBe('\r\n')
      return jpeg
    },
    leave: () => reader.cancel(),
  }
}

async function bench() {
  const server = startServer(0, {})
  stop = () => void server.stop()
  const address = `http://localhost:${server.port}/camera`
  const panel = new WebSocket(`ws://localhost:${server.port}/control`)
  await new Promise(resolve => (panel.onopen = resolve))
  const act = (action: HeadUnitAction) => panel.send(JSON.stringify({ type: 'headUnit', action }))
  const until = (match: (state: Extract<SimulatorMessage, { type: 'state' }>) => boolean) =>
    new Promise<void>(resolve => {
      panel.onmessage = ({ data }) => {
        const message: SimulatorMessage = JSON.parse(data)
        if (message.type === 'state' && match(message)) resolve()
      }
    })
  return { address, act, until }
}

test('the camera gives whole pictures one after another, until it is unplugged', async () => {
  const { address, act, until } = await bench()
  const response = await fetch(address)
  expect(response.headers.get('content-type')).toBe('multipart/x-mixed-replace; boundary=frame')
  expect(response.headers.get('access-control-allow-origin')).toBe('*')
  expect(response.headers.get('cache-control')).toBe('no-store')
  const parts = partsOf(response)
  for (let i = 0; i < 3; i++) {
    const jpeg = await parts.next()
    expect(jpeg!.subarray(0, 3).toString('hex')).toBe('ffd8ff')
    expect(jpeg!.subarray(-2).toString('hex')).toBe('ffd9')
  }

  act({ do: 'camera', plugged: false })
  while (await parts.next());
  expect((await fetch(address)).status).toBe(404)

  act({ do: 'camera', plugged: true })
  await until(({ headUnit }) => headUnit.rearCamera !== null)
  const again = partsOf(await fetch(address))
  expect(await again.next()).not.toBeNull()
  await again.leave()
})

test('a page from elsewhere does not see through the camera, not even in an <img>', async () => {
  const { address } = await bench()
  const status = async (headers: Record<string, string>) => {
    const response = await fetch(address, { headers })
    await response.body?.cancel()
    return response.status
  }
  expect(await status({ origin: 'https://elsewhere.example' })).toBe(403)
  expect(await status({ referer: 'https://elsewhere.example/' })).toBe(403)
  expect(await status({ referer: 'http://localhost:5174/' })).toBe(200)
})

test('nothing is drawn while nobody watches or the picture is frozen', async () => {
  const camera = new Camera()
  const engine = new Engine(systems)
  let looks = 0
  const car = { surroundings: engine.surroundings, get: (key: 'environment.night') => (looks++, engine.get(key)) } as unknown as Engine
  let now = 0
  const looked = () => {
    looks = 0
    camera.publish((now += 10), car)
    return looks > 0
  }
  expect(looked()).toBe(false)

  const parts = partsOf(camera.watch())
  camera.plug(true, true)
  expect(looked()).toBe(false)
  camera.plug(true)
  expect(looked()).toBe(true)
  expect(await parts.next()).not.toBeNull()

  await parts.leave()
  expect(looked()).toBe(false)
})
