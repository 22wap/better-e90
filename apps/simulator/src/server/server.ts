import { PROTOCOL_VERSION, type CarMessage, type ScreenMessage } from '@e90/protocol'
import type { ServerWebSocket } from 'bun'
import { Engine, STEP_SECONDS } from '../engine/engine'
import { systems } from '../engine/systems'
import { ScenarioPlayer } from '../scenario/player'
import type { Scenario } from '../scenario/scenario'
import type { PanelMessage, SimulatorMessage } from './control'
import { Feed, noFaults } from './feed'

type Client = { role: 'screen'; feed: Feed } | { role: 'panel' }

const PANEL_HZ = 10
/** After a long stall (laptop asleep), skip the lost time instead of simulating it all at once. */
const MAX_CATCH_UP = 0.25
const MAX_PACE = 60

export function startServer(port: number, scenarios: Record<string, Scenario>) {
  const engine = new Engine(systems)
  const player = new ScenarioPlayer(engine, scenarios)
  const screens = new Set<ServerWebSocket<Client>>()
  const panels = new Set<ServerWebSocket<Client>>()
  let faults = noFaults()
  let pace = 1

  const toPanels = (message: SimulatorMessage) => panels.forEach(panel => panel.send(JSON.stringify(message)))
  const toScreen = (screen: ServerWebSocket<Client>, message: CarMessage) => {
    const send = () => void (screen.readyState === WebSocket.OPEN && screen.send(JSON.stringify(message)))
    if (faults.latencyMs) setTimeout(send, faults.latencyMs)
    else send()
  }

  function runCommand(from: 'screen' | 'panel', name: string, args: unknown) {
    const result = engine.command(name, args)
    toPanels({ type: 'command', from, name, args, result })
    return result
  }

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
        return void runCommand('panel', message.name, message.args)
      case 'play':
        return player.play(message.scenario)
      case 'stop':
        return player.stop()
      case 'reset':
        player.stop()
        return engine.reset()
      case 'pace':
        pace = Math.min(MAX_PACE, Math.max(0, message.factor))
        return
      case 'link':
        faults = message.faults
        if (faults.offline) screens.forEach(screen => screen.close(1012, 'box offline'))
        return
    }
  }

  const server = Bun.serve<Client>({
    port,
    fetch(request, server) {
      const { pathname } = new URL(request.url)
      if (pathname === '/car' && faults.offline) return new Response('box offline', { status: 503 })
      const data: Client | null = pathname === '/car' ? { role: 'screen', feed: new Feed() } : pathname === '/control' ? { role: 'panel' } : null
      if (!data) return new Response('not found', { status: 404 })
      return server.upgrade(request, { data }) ? undefined : new Response('expected a WebSocket', { status: 426 })
    },
    websocket: {
      open(socket) {
        if (socket.data.role === 'screen') {
          screens.add(socket)
          return toScreen(socket, { type: 'hello', version: PROTOCOL_VERSION, source: 'simulator' })
        }
        panels.add(socket)
        const describe: SimulatorMessage = {
          type: 'describe',
          systems: systems.map(({ name, label, inputs }) => ({ name, label, inputs })),
          scenarios: Object.entries(scenarios).map(([name, { label, description, duration }]) => ({ name, label, description, duration })),
        }
        socket.send(JSON.stringify(describe))
      },
      message(socket, raw) {
        try {
          const message: unknown = JSON.parse(String(raw))
          if (socket.data.role === 'panel') return onPanel(message as PanelMessage)
          const { type, id, name, args } = message as ScreenMessage
          if (type === 'command') toScreen(socket, { type: 'result', id, result: runCommand('screen', name, args) })
        } catch (error) {
          toPanels({ type: 'error', message: `${socket.data.role}: ${(error as Error).message}` })
        }
      },
      close(socket) {
        screens.delete(socket)
        panels.delete(socket)
      },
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
    }
    for (const screen of screens) {
      if (screen.data.role !== 'screen') continue
      const values = screen.data.feed.next(engine, faults, now)
      if (values) toScreen(screen, { type: 'signals', values })
    }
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
        screens: screens.size,
      })
    }
  }, STEP_SECONDS * 1000)

  return {
    port: server.port!,
    stop() {
      clearInterval(timer)
      return server.stop(true)
    },
  }
}
