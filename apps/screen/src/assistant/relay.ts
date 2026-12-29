import { ASSISTANT_PORT, type AssistantEvent, type AssistantRequest, type AssistantStatus } from '@e90/protocol'
import { needsAnswer, type Handlers, type Line } from './line'
import type { Outcome } from './tools'

const ANSWER_TIMEOUT_MS = 6000

const address = () => new URLSearchParams(location.search).get('assistant') ?? `ws://${location.hostname}:${ASSISTANT_PORT}`

/** For the model. */
function tell(outcome: Outcome) {
  if ('done' in outcome) return [outcome.done, outcome.detail].filter(Boolean).join(', ')
  if ('tell' in outcome) return outcome.tell
  if ('close' in outcome) return ''
  return `Several places, already on the screen:\n${outcome.choices.map(({ name, detail }, i) => `${i + 1}. ${name}, ${detail ?? ''}`).join('\n')}`
}

/** One exchange with the model. What is said before the relay answers waits for it. */
export function openRelay(start: Omit<Extract<AssistantRequest, { type: 'start' }>, 'type'>, handlers: Handlers): Line {
  const socket = new WebSocket(`${address()}/exchange`)
  socket.binaryType = 'arraybuffer'
  const waiting: (string | ArrayBuffer)[] = []
  let answered = false
  let closed = false

  function send(message: string | ArrayBuffer) {
    if (answered) socket.send(message)
    else waiting.push(message)
  }
  const ask = (request: AssistantRequest) => send(JSON.stringify(request))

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
  ask({ type: 'start', ...start })

  return {
    hear: send,
    write: text => ask({ type: 'text', text }),
    report: (calls, outcomes) =>
      ask({ type: 'results', results: calls.map(({ id }, i) => ({ id, output: tell(outcomes[i]!) })), reply: needsAnswer(outcomes) }),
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
