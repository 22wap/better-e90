import type { CommandResult } from '@e90/protocol'
import { Engine, STEP_SECONDS } from '../engine/engine'
import { systems } from '../engine/systems'
import { DeviceFeed } from '../headunit/feed'
import { HeadUnit } from '../headunit/head-unit'
import { ScenarioPlayer } from '../scenario/player'
import type { Scenario } from '../scenario/scenario'
import type { PanelMessage, SimulatorMessage } from './control'
import { Endpoint, type Door, type Socket } from './endpoint'
import { Feed, noFaults } from './feed'
import { readPanelMessage } from './panel-message'

const PANEL_HZ = 10
/** After a long stall (laptop asleep), skip the lost time instead of simulating it all at once. */
const MAX_CATCH_UP = 0.25
const MAX_PACE = 60

/** A page from elsewhere must not drive the car behind the driver's back, nor look through its camera. Programs give no origin, and an <img> only its page. */
function isOurs(request: Request) {
  const origin = request.headers.get('origin') ?? request.headers.get('referer')
  if (origin === null) return true
  if (!URL.canParse(origin)) return false
  const { hostname } = new URL(origin)
  return hostname === new URL(request.url).hostname || hostname === 'localhost' || hostname === '127.0.0.1'
}

export function startServer(port: number, scenarios: Record<string, Scenario>, hostname = '127.0.0.1') {
  const engine = new Engine(systems)
  const player = new ScenarioPlayer(engine, scenarios)
  const headUnit = new HeadUnit()
  const panels = new Set<Socket>()
  let faults = noFaults()
  let pace = 1

  const toPanels = (message: SimulatorMessage) => panels.forEach(panel => panel.send(JSON.stringify(message)))

  function log(from: 'screen' | 'panel', to: 'car' | 'headUnit', name: string, args: unknown, result: CommandResult) {
    toPanels({ type: 'command', from, to, name, args, result })
    return result
  }

  const carEndpoint = new Endpoint(
    'Voiture simulée',
    () => {
      const feed = new Feed()
      return now => {
        const values = feed.next(engine, faults, now)
        return values && { type: 'signals', values }
      }
    },
    (name, args) => log('screen', 'car', name, args, engine.command(name, args)),
  )
  const deviceEndpoint = new Endpoint(
    'Poste simulé',
    () => {
      const feed = new DeviceFeed()
      return now => {
        const state = feed.next(headUnit.state, now)
        return state && { type: 'state', state }
      }
    },
    (name, args) => log('screen', 'headUnit', name, args, headUnit.command(name, args)),
  )

  /** Scenario files are written by hand: a mistake in one must not stop the car. */
  function advanceScenario() {
    try {
      player.advance()
    } catch (error) {
      toPanels({ type: 'error', message: `scenario ${player.current?.name}: ${(error as Error).message}` })
      player.stop()
    }
  }

  function onPanel(message: PanelMessage) {
    switch (message.type) {
      case 'input':
        return engine.setInput(message.path, message.value)
      case 'force':
        return engine.force(message.key, message.value)
      case 'release':
        return engine.release(message.key)
      case 'command':
        return void log('panel', 'car', message.name, message.args, engine.command(message.name, message.args))
      case 'play':
        return player.play(message.scenario)
      case 'stop':
        return player.stop()
      case 'reset':
        player.stop()
        return engine.reset()
      case 'pace':
        pace = Math.min(MAX_PACE, message.factor)
        return
      case 'link':
        faults = message.faults
        carEndpoint.latencyMs = faults.latencyMs
        if (faults.offline) carEndpoint.disconnectAll('box offline')
        return
      case 'headUnit': {
        const refusal = headUnit.act(message.action)
        if (refusal) throw new Error(refusal)
      }
    }
  }

  const panelDoor: Door = {
    open(socket) {
      panels.add(socket)
      const describe: SimulatorMessage = {
        type: 'describe',
        systems: systems.map(({ name, label, inputs }) => ({ name, label, inputs })),
        scenarios: Object.entries(scenarios).map(([name, { label, description, duration }]) => ({ name, label, description, duration })),
      }
      socket.send(JSON.stringify(describe))
    },
    message: (_socket, message) => onPanel(readPanelMessage(message)),
    close: socket => void panels.delete(socket),
  }
  const doors = new Map<string, Door>([
    ['/car', carEndpoint],
    ['/device', deviceEndpoint],
    ['/control', panelDoor],
  ])

  const server = Bun.serve<Socket['data']>({
    port,
    hostname,
    fetch(request, server) {
      if (!isOurs(request)) return new Response(null, { status: 403 })
      const path = new URL(request.url).pathname
      if (path === '/camera') {
        // A frozen camera keeps silent for as long as it wants.
        server.timeout(request, 0)
        return headUnit.camera.watch()
      }
      const door = doors.get(path)
      if (!door) return new Response('not found', { status: 404 })
      if (door === carEndpoint && faults.offline) return new Response('box offline', { status: 503 })
      return server.upgrade(request, { data: { path, door } }) ? undefined : new Response('expected a WebSocket', { status: 426 })
    },
    websocket: {
      open: socket => socket.data.door.open(socket),
      message(socket, raw) {
        try {
          socket.data.door.message(socket, JSON.parse(String(raw)))
        } catch (error) {
          toPanels({ type: 'error', message: `${socket.data.path}: ${(error as Error).message}` })
        }
      },
      close: socket => socket.data.door.close(socket),
    },
  })

  let last = performance.now() / 1000
  let owed = 0
  let nextPanelAt = 0
  const timer = setInterval(() => {
    const now = performance.now() / 1000
    owed += Math.min(MAX_CATCH_UP, now - last) * pace
    last = now
    for (; owed >= STEP_SECONDS; owed -= STEP_SECONDS) {
      advanceScenario()
      engine.step()
      headUnit.step(STEP_SECONDS, engine)
    }
    carEndpoint.publish(now)
    deviceEndpoint.publish(now)
    headUnit.camera.publish(now, engine)
    if (panels.size && now >= nextPanelAt) {
      nextPanelAt = now + 1 / PANEL_HZ
      toPanels({
        type: 'state',
        time: engine.time,
        pace,
        signals: engine.snapshot,
        inputs: engine.inputs,
        forced: engine.forcedKeys,
        faults,
        scenario: player.current,
        screens: carEndpoint.size,
        surroundings: { pose: engine.surroundings.pose, obstacles: engine.surroundings.obstacles },
        headUnit: { ...headUnit.state, satellites: headUnit.satellites, followingRoute: headUnit.followingRoute, cameraFrozen: headUnit.camera.frozen },
      })
    }
  }, STEP_SECONDS * 1000)

  return {
    port: server.port!,
    stop() {
      clearInterval(timer)
      headUnit.camera.plug(false)
      return server.stop(true)
    },
  }
}
