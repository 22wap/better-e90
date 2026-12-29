import { ASSISTANT_SAMPLE_RATE, type AssistantEvent, type AssistantRequest, type AssistantStatus } from '@e90/protocol'
import { afterAll, expect, test } from 'bun:test'
import { followWords } from '../src/live-words'
import { Recording } from '../src/recording'
import { startRelay } from '../src/relay'

const KEY = 'sk-test-secret'

/** A service that hears "Bonjour" in any sound, answers with a call, no longer has the model `gone`, and lets the key out when it complains. */
const received: { type: string; audio?: string }[] = []
/** Bytes of each sound to transcribe. */
const transcribed: number[] = []
const complaint = (code: string) => ({ error: { type: 'invalid_request_error', code, message: `Something is wrong with ${KEY}` } })
const service = Bun.serve({
  port: 0,
  async fetch(request, server) {
    if (request.headers.get('authorization') !== `Bearer ${KEY}`) return new Response(null, { status: 401 })
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/down')) return Response.json(complaint('server_error'), { status: 503 })
    if (pathname === '/models/gone') return Response.json(complaint('model_not_found'), { status: 404 })
    if (pathname === '/audio/transcriptions') {
      const form = await request.formData()
      if (form.get('model') === 'gone') return Response.json(complaint('model_not_found'), { status: 404 })
      transcribed.push((form.get('file') as File).size)
      return Response.json({ text: 'Bonjour.' })
    }
    return server.upgrade(request) ? undefined : Response.json({})
  },
  websocket: {
    async message(socket, data) {
      const message = JSON.parse(data as string) as (typeof received)[number]
      received.push(message)
      const say = (event: object) => socket.send(JSON.stringify(event))
      if (message.type === 'session.update') {
        // Slower than the driver.
        await Bun.sleep(50)
        say({ type: 'session.updated' })
      }
      if (message.audio !== 'Ag==') return
      say({ type: 'error', ...complaint('odd') })
      say({ type: 'input_audio_buffer.speech_started', audio_start_ms: 0 })
      say({ type: 'input_audio_buffer.speech_stopped', audio_end_ms: 10 })
      say({ type: 'response.created', response: { metadata: null } })
      say({ type: 'response.done', response: { status: 'completed', output: [{ type: 'function_call', call_id: 'a', name: 'go_to', arguments: '{}' }] } })
    },
  },
})

const serviceUrl = `http://localhost:${service.port}`
const serviceWith = (key: string | null, url = serviceUrl) => ({ url, key, model: 'm', transcriptionModels: ['gone', 'still-there'], voice: 'v' })
const relayWith = (key: string | null, url?: string) => startRelay({ port: 0, hostname: '127.0.0.1', hosts: [], service: serviceWith(key, url) })
const relays: ReturnType<typeof relayWith>[] = []
afterAll(() => [service, ...relays].forEach(server => void server.stop(true)))

const start: AssistantRequest = { type: 'start', instructions: '', tools: [], aloud: true }

/** Everything the screen is told until `enough`. */
async function exchange(relay: ReturnType<typeof relayWith>, sounds: number[], enough: (event: AssistantEvent) => boolean) {
  relays.push(relay)
  const socket = new WebSocket(`ws://localhost:${relay.port}/exchange`, { headers: { origin: 'http://localhost:5174' } } as never)
  const told: string[] = []
  await new Promise<void>(resolve => {
    socket.onopen = () => {
      socket.send(JSON.stringify(start))
      for (const sound of sounds) socket.send(new Uint8Array([sound]))
    }
    socket.onmessage = ({ data }) => {
      told.push(data as string)
      if (enough(JSON.parse(data as string))) resolve()
    }
  })
  socket.close()
  return told
}

test('only a page of this machine may ask', async () => {
  const relay = relayWith(KEY)
  relays.push(relay)
  const ask = async (headers: Record<string, string>) => (await fetch(`http://localhost:${relay.port}/status`, { headers })).status
  expect(await ask({ origin: 'http://localhost:5174' })).toBe(200)
  expect(await ask({})).toBe(403)
  expect(await ask({ origin: 'http://elsewhere.example' })).toBe(403)
  // A name made to point here.
  expect(await ask({ origin: 'http://elsewhere.example', host: `elsewhere.example:${relay.port}` })).toBe(403)
})

test('loses nothing said before the service is ready, and never tells the key', async () => {
  const told = await exchange(relayWith(KEY), [0, 1, 2], event => event.type === 'heard' && event.final)
  expect(received.map(({ type, audio }) => audio ?? type)).toEqual(['session.update', 'AA==', 'AQ==', 'Ag=='])
  const events = told.map(text => JSON.parse(text) as AssistantEvent)
  expect(events).toContainEqual({ type: 'calls', calls: [{ id: 'a', name: 'go_to', args: '{}' }] })
  expect(events.at(-1)).toEqual({ type: 'heard', text: 'Bonjour.', final: true })
  expect(told.join()).not.toContain(KEY)
})

test('stops lending the key past a number of exchanges', async () => {
  const relay = relayWith(KEY)
  relays.push(relay)
  /** The first thing said to a new exchange, null when it is let in. */
  const enter = () =>
    new Promise<{ socket: WebSocket; told: string | null }>(resolve => {
      const socket = new WebSocket(`ws://localhost:${relay.port}/exchange`, { headers: { origin: 'http://localhost:5174' } } as never)
      socket.onmessage = ({ data }) => resolve({ socket, told: data as string })
      socket.onopen = () => setTimeout(() => resolve({ socket, told: null }), 15)
    })
  const leave = (socket: WebSocket) => new Promise(resolve => ((socket.onclose = resolve), socket.close()))
  const limit = JSON.stringify({ type: 'problem', problem: 'limit' })

  const both = await Promise.all([enter(), enter()])
  expect((await enter()).told).toBe(limit)
  await Promise.all(both.map(({ socket }) => leave(socket)))

  let entered = 2
  for (; entered < 100; entered++) {
    const { socket, told } = await enter()
    if (told) {
      expect(told).toBe(limit)
      break
    }
    await leave(socket)
  }
  expect(entered).toBe(40)
})

test('writes the words with another model when the first one is gone', async () => {
  const relay = relayWith(KEY)
  await exchange(relay, [2], event => event.type === 'heard' && event.final && event.text === 'Bonjour.')
  const status = await fetch(`http://localhost:${relay.port}/status`, { headers: { origin: 'http://localhost:5174' } })
  expect((await status.json()) as AssistantStatus).toEqual({ state: 'ready', model: 'm', transcriptionModel: 'still-there' })
})

test('a long sentence is not billed again and again', async () => {
  const recording = new Recording()
  const second = ASSISTANT_SAMPLE_RATE * 2
  transcribed.length = 0
  const words = followWords(serviceWith(KEY), recording, 0, () => {})
  for (let said = 0; said < 30; said += 0.5) {
    recording.add(new Uint8Array(second / 2))
    await Bun.sleep(45)
  }
  words.drop()
  const seconds = transcribed.map(bytes => bytes / second)
  expect(Math.max(...seconds)).toBeLessThan(16)
  expect(seconds.reduce((sum, one) => sum + one, 0)).toBeLessThan(6.5 * 15)
})

test('says why it cannot answer', async () => {
  const problemOf = async (relay: ReturnType<typeof relayWith>) => JSON.parse((await exchange(relay, [], event => event.type === 'problem')).at(-1)!)
  expect(await problemOf(relayWith(null))).toEqual({ type: 'problem', problem: 'notConfigured' })
  expect(await problemOf(relayWith('sk-wrong'))).toEqual({ type: 'problem', problem: 'refused' })
  expect(await problemOf(relayWith(KEY, 'http://localhost:1'))).toEqual({ type: 'problem', problem: 'offline' })
  // An outage says nothing about the key.
  expect(await problemOf(relayWith(KEY, `${serviceUrl}/down`))).toEqual({ type: 'problem', problem: 'offline' })
})

test('survives a message it does not understand', async () => {
  const relay = relayWith(KEY)
  relays.push(relay)
  for (const nonsense of ['not json', '{"type":"start"}']) {
    const socket = new WebSocket(`ws://localhost:${relay.port}/exchange`, { headers: { origin: 'http://localhost:5174' } } as never)
    socket.onopen = () => socket.send(nonsense)
    await new Promise(resolve => (socket.onclose = resolve))
  }
  expect((await fetch(`http://localhost:${relay.port}/status`, { headers: { origin: 'http://localhost:5174' } })).status).toBe(200)
})
