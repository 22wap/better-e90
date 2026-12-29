import { ASSISTANT_PORT, type AssistantEvent, type AssistantProblem, type AssistantRequest, type AssistantStatus } from '@e90/protocol'

const ANSWER_TIMEOUT_MS = 6000

const address = () => new URLSearchParams(location.search).get('assistant') ?? `ws://${location.hostname}:${ASSISTANT_PORT}`

/** The relay itself may be missing. */
export type Problem = AssistantProblem | 'unreachable'

export type Relay = { send(request: AssistantRequest): void; sendSound(sound: ArrayBuffer): void; close(): void }

/** One exchange. What is sent before the relay answers waits for it. */
export function openRelay(handlers: { event(event: AssistantEvent): void; sound(sound: ArrayBuffer): void; lost(problem: Problem): void }): Relay {
  const socket = new WebSocket(`${address()}/exchange`)
  socket.binaryType = 'arraybuffer'
  const waiting: (string | ArrayBuffer)[] = []
  let answered = false
  let closed = false

  function send(message: string | ArrayBuffer) {
    if (answered) socket.send(message)
    else waiting.push(message)
  }

  socket.onopen = () => {
    answered = true
    waiting.splice(0).forEach(message => socket.send(message))
  }
  socket.onmessage = ({ data }) => {
    if (closed) return
    if (typeof data === 'string') handlers.event(JSON.parse(data) as AssistantEvent)
    else handlers.sound(data as ArrayBuffer)
  }
  socket.onclose = () => void (closed || handlers.lost(answered ? 'failed' : 'unreachable'))

  return {
    send: request => send(JSON.stringify(request)),
    sendSound: send,
    close() {
      closed = true
      socket.close()
    },
  }
}

export async function askStatus(): Promise<AssistantStatus | null> {
  try {
    const response = await fetch(`${address().replace('ws', 'http')}/status`, { signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS) })
    return response.ok ? ((await response.json()) as AssistantStatus) : null
  } catch {
    return null
  }
}
