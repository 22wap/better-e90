import type { PanelMessage, SimulatorMessage } from '../../src/server/control'

export type Send = (message: PanelMessage) => void
type Handlers = { [T in SimulatorMessage['type']]: (message: Extract<SimulatorMessage, { type: T }>) => void }

const RETRY_MS = 1000

/** Stays connected to the simulator: tries again until it answers. */
export function connect(address: URL, handlers: Handlers, onStatus: (connected: boolean) => void): Send {
  let socket: WebSocket
  const open = () => {
    socket = new WebSocket(address)
    socket.onopen = () => onStatus(true)
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data) as SimulatorMessage
      handlers[message.type](message as never)
    }
    socket.onclose = () => {
      onStatus(false)
      setTimeout(open, RETRY_MS)
    }
  }
  open()
  return message => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }
}
