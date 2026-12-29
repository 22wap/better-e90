import { PROTOCOL_VERSION, type CommandResult, type ScreenMessage } from '@e90/protocol'
import type { Link, LinkEvents } from './link'

const RETRY_MS = 1000
const ANSWER_TIMEOUT_MS = 3000

type Framing =
  | { type: 'hello'; version: number; name: string; software: string }
  | { type: 'result'; id: number; result: CommandResult }

/** Speaks the protocol over a WebSocket. `read` picks the values out of the messages that carry some. */
export function webSocketLink<Values, Commands, Carrier extends { type: string }>(url: string, read: (message: Carrier) => Values): Link<Values, Commands> {
  let socket: WebSocket | null = null
  let nextId = 1
  const waiting = new Map<number, (result: CommandResult) => void>()

  function answer(id: number, result: CommandResult) {
    waiting.get(id)?.(result)
    waiting.delete(id)
  }

  function ask(message: (id: number) => ScreenMessage): Promise<CommandResult> {
    if (socket?.readyState !== WebSocket.OPEN) return Promise.resolve({ ok: false, reason: 'offline' })
    const id = nextId++
    socket.send(JSON.stringify(message(id)))
    return new Promise(resolve => {
      const timer = setTimeout(() => answer(id, { ok: false, reason: 'offline', detail: 'no answer' }), ANSWER_TIMEOUT_MS)
      waiting.set(id, result => {
        clearTimeout(timer)
        resolve(result)
      })
    })
  }

  return {
    open(events: LinkEvents<Values>) {
      let retry: ReturnType<typeof setTimeout> | undefined
      let closed = false

      function connect() {
        const current = new WebSocket(url)
        socket = current
        let compatible = false
        events.status('connecting')
        current.onmessage = ({ data }) => {
          const message = JSON.parse(data) as Framing | Carrier
          if (message.type === 'hello') {
            const { version, name, software } = message as Extract<Framing, { type: 'hello' }>
            compatible = version === PROTOCOL_VERSION
            events.identity({ name, software })
            events.status(compatible ? 'online' : 'incompatible')
          } else if (message.type === 'result') {
            const { id, result } = message as Extract<Framing, { type: 'result' }>
            answer(id, result)
          } else if (compatible) events.values(read(message as Carrier))
        }
        current.onclose = () => {
          for (const id of [...waiting.keys()]) answer(id, { ok: false, reason: 'offline' })
          if (closed) return
          events.status('connecting')
          retry = setTimeout(connect, RETRY_MS)
        }
      }

      connect()
      return () => {
        closed = true
        clearTimeout(retry)
        socket?.close()
      }
    },

    send: (name, args) => ask(id => ({ type: 'command', id, name, args })),

    async ping() {
      const start = performance.now()
      const { ok } = await ask(id => ({ type: 'ping', id }))
      return ok ? performance.now() - start : null
    },
  }
}
