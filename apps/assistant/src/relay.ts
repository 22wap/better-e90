import type { AssistantEvent, AssistantRequest, AssistantStatus } from '@e90/protocol'
import type { ServerWebSocket } from 'bun'
import { isIP } from 'node:net'
import { createExchange } from './exchange'
import { checkService, type Service } from './service'

const LARGEST_MESSAGE_BYTES = 32_768
const MOST_EXCHANGES = 2

type Socket = ServerWebSocket<{ exchange?: ReturnType<typeof createExchange> }>

/** Names nobody can point at this machine from the internet: a hostile page must not pass for the screen. */
const isLocal = (host: string) => host === 'localhost' || isIP(host.replace(/^\[|\]$/g, '')) > 0 || host.endsWith('.local') || !host.includes('.')

/** Only a page served by this very machine may ask, whatever its port. `hosts`: other names this machine is known by. */
export function isFromScreen(request: Request, hosts: readonly string[]) {
  const origin = request.headers.get('origin')
  const { hostname } = new URL(request.url)
  return origin !== null && URL.canParse(origin) && new URL(origin).hostname === hostname && (isLocal(hostname) || hosts.includes(hostname))
}

/** Keeps the key, and lends the assistant to the screen. Nothing said is written anywhere. */
export function startRelay({ port, hosts, service }: { port: number; hosts: readonly string[]; service: Service }) {
  let open = 0

  return Bun.serve({
    port,
    async fetch(request, server) {
      if (!isFromScreen(request, hosts)) return new Response(null, { status: 403 })
      const { pathname } = new URL(request.url)
      if (pathname === '/exchange' && server.upgrade(request, { data: {} })) return
      if (pathname !== '/status') return new Response(null, { status: 404 })
      const status: AssistantStatus = { state: await checkService(service), model: service.model }
      return Response.json(status, { headers: { 'access-control-allow-origin': request.headers.get('origin')! } })
    },
    websocket: {
      data: {} as Socket['data'],
      maxPayloadLength: LARGEST_MESSAGE_BYTES,
      open(socket: Socket) {
        open++
        const event = (event: AssistantEvent) => void socket.send(JSON.stringify(event))
        if (open > MOST_EXCHANGES) {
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
