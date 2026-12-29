import type { AssistantEvent, AssistantRequest } from '@e90/protocol'
import type { ServerWebSocket } from 'bun'
import { isIP } from 'node:net'
import { createExchange } from './exchange'
import { describeService, type Service } from './service'

const LARGEST_MESSAGE_BYTES = 32_768
const MOST_EXCHANGES = 2
const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS
/** Far more than a driver needs, and far less than a program gone mad would spend. */
const MOST_AN_HOUR = 40
const MOST_A_DAY = 150

type Socket = ServerWebSocket<{ exchange?: ReturnType<typeof createExchange> }>

/** Names nobody can point at this machine from the internet: a hostile page must not pass for the screen. */
const isLocal = (host: string) => host === 'localhost' || isIP(host.replace(/^\[|\]$/g, '')) > 0 || host.endsWith('.local') || !host.includes('.')

/** Only a page served by this very machine may ask, whatever its port. `hosts`: other names this machine is known by. */
export function isFromScreen(request: Request, hosts: readonly string[]) {
  const origin = request.headers.get('origin')
  const { hostname } = new URL(request.url)
  return origin !== null && URL.canParse(origin) && new URL(origin).hostname === hostname && (isLocal(hostname) || hosts.includes(hostname))
}

type RelayOptions = {
  port: number
  /** Where to listen: whoever reaches it spends the key. */
  hostname: string
  hosts: readonly string[]
  service: Service
}

/** Keeps the key, and lends the assistant to the screen. Nothing said is written anywhere. */
export function startRelay({ port, hostname, hosts, service }: RelayOptions) {
  let open = 0
  /** When each exchange of the last day began, the oldest first. */
  let began: number[] = []

  function isAllowed() {
    const now = performance.now()
    began = began.filter(date => now - date < DAY_MS)
    if (open > MOST_EXCHANGES || began.length >= MOST_A_DAY || (began.at(-MOST_AN_HOUR) ?? -Infinity) > now - HOUR_MS) return false
    began.push(now)
    return true
  }

  return Bun.serve({
    port,
    hostname,
    async fetch(request, server) {
      if (!isFromScreen(request, hosts)) return new Response(null, { status: 403 })
      const { pathname } = new URL(request.url)
      if (pathname === '/exchange' && server.upgrade(request, { data: {} })) return
      if (pathname !== '/status') return new Response(null, { status: 404 })
      return Response.json(await describeService(service), { headers: { 'access-control-allow-origin': request.headers.get('origin')! } })
    },
    websocket: {
      data: {} as Socket['data'],
      maxPayloadLength: LARGEST_MESSAGE_BYTES,
      open(socket: Socket) {
        open++
        const event = (event: AssistantEvent) => void socket.send(JSON.stringify(event))
        if (!isAllowed()) {
          event({ type: 'problem', problem: 'limit' })
          return socket.close()
        }
        socket.data.exchange = createExchange(service, { event, sound: sound => void socket.send(sound), close: () => socket.close() })
      },
      message(socket: Socket, message) {
        const { exchange } = socket.data
        if (typeof message !== 'string') return exchange?.sound(message)
        try {
          exchange?.request(JSON.parse(message) as AssistantRequest)
        } catch {
          // Not something the screen says: it must not take the relay down.
          socket.close(1007)
        }
      },
      close({ data: { exchange } }: Socket) {
        open--
        exchange?.close()
      },
    },
  })
}
