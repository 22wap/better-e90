import { PROTOCOL_VERSION, type CarMessage, type CommandResult, type ScreenMessage } from '@e90/protocol'
import type { CarLink, LinkEvents } from '../link'

const RETRY_MS = 1000
const ANSWER_TIMEOUT_MS = 3000

/** Speaks the car protocol over a WebSocket: the simulator today, our box tomorrow. */
export function webSocketLink(url: string): CarLink {
  let socket: WebSocket | null = null
  let nextId = 1
  const waiting = new Map<number, (result: CommandResult) => void>()

  function answer(id: number, result: CommandResult) {
    waiting.get(id)?.(result)
    waiting.delete(id)
  }

  return {
    open(events: LinkEvents) {
      let retry: ReturnType<typeof setTimeout> | undefined
      let closed = false

      function connect() {
        const current = new WebSocket(url)
        socket = current
        let compatible = false
        events.status('connecting')
        current.onmessage = ({ data }) => {
          const message = JSON.parse(data) as CarMessage
          switch (message.type) {
            case 'hello':
              compatible = message.version === PROTOCOL_VERSION
              return events.status(compatible ? 'online' : 'incompatible')
            case 'signals':
              return compatible ? events.signals(message.values) : undefined
            case 'result':
              return answer(message.id, message.result)
          }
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

    send(name, args) {
      if (socket?.readyState !== WebSocket.OPEN) return Promise.resolve({ ok: false, reason: 'offline' })
      const id = nextId++
      const message: ScreenMessage = { type: 'command', id, name, args }
      socket.send(JSON.stringify(message))
      return new Promise(resolve => {
        const timer = setTimeout(() => answer(id, { ok: false, reason: 'offline', detail: 'no answer' }), ANSWER_TIMEOUT_MS)
        waiting.set(id, result => {
          clearTimeout(timer)
          resolve(result)
        })
      })
    },
  }
}
