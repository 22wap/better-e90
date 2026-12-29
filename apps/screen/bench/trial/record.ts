/**
 * Records the trip of the trial from the simulator: `bun run bench/trial/record.ts`, with the routing service of `bun run dev`.
 * To be done again when the protocol changes.
 */
import type { DeviceMessage, CarMessage, ScreenMessage } from '@e90/protocol'
import type { PanelMessage } from '../../../simulator/src/server/control'
import { decodePolyline } from '../../src/navigation/engines/polyline'
import type { ValhallaAnswer } from '../../src/navigation/engines/valhalla'
import { open, retry, wait } from '../dev-tools'
import type { Heard, Recording } from './recording'

const PORT = 20_000 + Math.floor(Math.random() * 20_000)
const ROUTES = process.env.ROUTES ?? 'http://localhost:4300'
const FROM = { longitude: 2.2945, latitude: 48.8584 }
const TO = { name: 'Place de la République', detail: 'Paris', longitude: 2.3636, latitude: 48.8675 }
const PARKED_MS = 5000
const DRIVE_MS = 62_000
const STANDING_MS = 12_000

const response = await fetch(`${ROUTES}/route`, {
  method: 'POST',
  body: JSON.stringify({
    locations: [FROM, TO].map(({ longitude, latitude }) => ({ lon: longitude, lat: latitude })),
    costing: 'auto',
    language: 'fr-FR',
    units: 'kilometers',
    shape_format: 'polyline6',
  }),
})
if (!response.ok) throw new Error(`Pas d’itinéraire : ${response.status}`)
const route = (await response.json()) as ValhallaAnswer
const points = decodePolyline(route.trip.legs[0].shape)

const simulator = Bun.spawn(['bun', 'run', 'src/main.ts'], {
  cwd: `${import.meta.dir}/../../../simulator`,
  env: { ...process.env, SIMULATOR_PORT: String(PORT) },
  stdout: 'ignore',
})
try {
  const connect = (path: string) => open(`ws://127.0.0.1:${PORT}/${path}`)
  const panel = await retry(() => connect('control'), 'Le simulateur ne répond pas')
  const tell = (message: PanelMessage) => panel.send(JSON.stringify(message))
  const input = (values: Record<string, string | number | boolean>) =>
    Object.entries(values).forEach(([path, value]) => tell({ type: 'input', path, value }))

  tell({ type: 'headUnit', action: { do: 'moveTo', ...FROM } })
  input({ 'body.remote': 'unlock' })
  await wait(500)
  input({ 'body.beltDriver': true, 'power.key': 'on' })
  await wait(1000)
  input({ 'power.key': 'start' })
  await wait(8000)

  let part: Heard[] = []
  let startedAt = performance.now()
  const at = () => Math.round(performance.now() - startedAt)
  function begin() {
    part = []
    startedAt = performance.now()
    return part
  }

  const parked = begin()
  const [car, device] = await Promise.all([connect('car'), connect('device')])
  car.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as CarMessage
    if (message.type === 'signals') part.push([at(), 'car', message.values])
  }
  device.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as DeviceMessage
    if (message.type === 'state') part.push([at(), 'device', message.state])
  }
  await wait(PARKED_MS)

  const drive = begin()
  const follow: ScreenMessage = { type: 'command', id: 1, name: 'position.followRoute', args: { points } }
  device.send(JSON.stringify(follow))
  input({ 'drive.handbrake': false, 'drive.autoShift': true, 'drive.targetSpeed': 50, 'drive.autopilot': true })
  await wait(DRIVE_MS)
  input({ 'drive.targetSpeed': 0 })
  await wait(STANDING_MS)

  const recording: Recording = { destination: TO, route, parked, drive }
  const file = Bun.file(`${import.meta.dir}/recording.json`)
  await file.write(JSON.stringify(recording))
  console.log(`${parked.length + drive.length} messages, ${Math.round(file.size / 1000)} ko`)
} finally {
  simulator.kill()
}
process.exit(0)
