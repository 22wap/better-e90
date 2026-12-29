import { PROTOCOL_VERSION, type CommandResult, type ScreenMessage } from '@e90/protocol'
import type { Link, LinkEvents } from './link'

const RETRY_MS = 1000
const ANSWER_TIMEOUT_MS = 3000
/** The other side only says what changes: after one silent turn it is asked for a sign of life, after `SILENT_TURNS` the link is dead. */
const TURN_MS = 1000
const SILENT_TURNS = 3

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
      /** To connect again, or to listen for a sign of life. */
      let timer: ReturnType<typeof setTimeout> | undefined

      function connect() {
        const current = new WebSocket(url)
        socket = current
        let compatible = false
        let heard = false
        let silent = 0
        events.status('connecting')

        /** In turns rather than by the clock: a screen too busy to read its messages must not find the link dead. */
        function listen() {
          silent = heard ? 0 : silent + 1
          heard = false
          if (silent === SILENT_TURNS) return drop(0)
          if (silent === 1) void ask(id => ({ type: 'ping', id }))
          timer = setTimeout(listen, TURN_MS)
        }

        function drop(retryAfter: number) {
          clearTimeout(timer)
          current.onmessage = current.onclose = null
          // On a dead link this may last: nothing waits for it.
          current.close()
          for (const id of [...waiting.keys()]) answer(id, { ok: false, reason: 'offline' })
          events.status('connecting')
          timer = setTimeout(connect, retryAfter)
        }

        current.onmessage = ({ data }) => {
          heard = true
          const message = JSON.parse(data) as Framing | Carrier
          if (message.type === 'hello') {
            const { version, name, software } = message as Extract<Framing, { type: 'hello' }>
            compatible = version === PROTOCOL_VERSION
            events.identity({ name, software })
            events.status(compatible ? 'online' : 'incompatible')
            if (!compatible) clearTimeout(timer)
          } else if (message.type === 'result') {
            const { id, result } = message as Extract<Framing, { type: 'result' }>
            answer(id, result)
          } else if (compatible) events.values(read(message as Carrier))
        }
        current.onclose = () => drop(RETRY_MS)
        timer = setTimeout(listen, TURN_MS)
      }

      connect()
      return () => {
        clearTimeout(timer)
        if (!socket) return
        socket.onmessage = socket.onclose = null
        socket.close()
        for (const id of [...waiting.keys()]) answer(id, { ok: false, reason: 'offline' })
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
