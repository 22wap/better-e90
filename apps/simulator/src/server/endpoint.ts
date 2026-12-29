import { PROTOCOL_VERSION, type CarMessage, type CommandResult, type DeviceMessage, type ScreenMessage } from '@e90/protocol'
import type { ServerWebSocket } from 'bun'

/** What answers on one address. */
export type Door = {
  open(socket: Socket): void
  message(socket: Socket, message: unknown): void
  close(socket: Socket): void
}
export type Socket = ServerWebSocket<{ path: string; door: Door }>

type Message = CarMessage | DeviceMessage
/** What one client does not know yet, null when it is up to date. `now` in seconds of real time. */
type News = (now: number) => Message | null

const SOFTWARE = '0.2.0'

/** Our side of the protocol, the same for the car and the head unit: hello, what changes, answers. */
export class Endpoint implements Door {
  latencyMs = 0
  private readonly clients = new Map<Socket, News>()

  constructor(
    private readonly name: string,
    private readonly follow: () => News,
    private readonly run: (name: string, args: unknown) => CommandResult,
  ) {}

  get size() {
    return this.clients.size
  }

  open(socket: Socket) {
    this.clients.set(socket, this.follow())
    this.send(socket, { type: 'hello', version: PROTOCOL_VERSION, name: this.name, software: SOFTWARE })
  }

  message(socket: Socket, message: unknown) {
    const asked = message as ScreenMessage
    const result: CommandResult = asked.type === 'ping' ? { ok: true } : this.run(asked.name, asked.args)
    this.send(socket, { type: 'result', id: asked.id, result })
  }

  close(socket: Socket) {
    this.clients.delete(socket)
  }

  publish(now: number) {
    for (const [socket, news] of this.clients) {
      const message = news(now)
      if (message) this.send(socket, message)
    }
  }

  disconnectAll(reason: string) {
    for (const socket of this.clients.keys()) socket.close(1012, reason)
  }

  private send(socket: Socket, message: Message) {
    const send = () => void (socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message)))
    if (this.latencyMs) setTimeout(send, this.latencyMs)
    else send()
  }
}
