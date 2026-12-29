import type { AssistantEvent, AssistantRequest } from '@e90/protocol'
import { afterAll, expect, test } from 'bun:test'
import { startRelay } from '../src/relay'

const KEY = 'sk-test-secret'

/** A service that hears "Bonjour" in any sound, and answers with a call. */
const received: { type: string; audio?: string }[] = []
const service = Bun.serve({
  port: 0,
  fetch(request, server) {
    if (request.headers.get('authorization') !== `Bearer ${KEY}`) return new Response(null, { status: 401 })
    const { pathname } = new URL(request.url)
    if (pathname === '/audio/transcriptions') return Response.json({ text: 'Bonjour.' })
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
      say({ type: 'input_audio_buffer.speech_started', audio_start_ms: 0 })
      say({ type: 'input_audio_buffer.speech_stopped', audio_end_ms: 10 })
      say({ type: 'response.created', response: { metadata: null } })
      say({ type: 'response.done', response: { status: 'completed', output: [{ type: 'function_call', call_id: 'a', name: 'go_to', arguments: '{}' }] } })
    },
  },
})

const relayWith = (key: string | null, url = `http://localhost:${service.port}`) =>
  startRelay({ port: 0, hosts: [], service: { url, key, model: 'm', transcriptionModel: 'gpt-4o-mini-transcribe', voice: 'v' } })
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

test('says why it cannot answer', async () => {
  const problemOf = async (relay: ReturnType<typeof relayWith>) => JSON.parse((await exchange(relay, [], event => event.type === 'problem')).at(-1)!)
  expect(await problemOf(relayWith(null))).toEqual({ type: 'problem', problem: 'notConfigured' })
  expect(await problemOf(relayWith('sk-wrong'))).toEqual({ type: 'problem', problem: 'refused' })
  expect(await problemOf(relayWith(KEY, 'http://localhost:1'))).toEqual({ type: 'problem', problem: 'offline' })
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
