import { ASSISTANT_SAMPLE_RATE, type AssistantEvent, type AssistantProblem, type AssistantRequest } from '@e90/protocol'
import { followWords } from './live-words'
import { Recording } from './recording'
import { authorization, checkService, type Service } from './service'

const CONNECT_TIMEOUT_MS = 4000
const LONGEST_EXCHANGE_MS = 120_000
const LONGEST_SOUND_MS = 90_000
const MOST_TURNS = 30
const LONGEST_ANSWER_TOKENS = 1200
/** Sound kept before the first word, so as not to bite its beginning. */
const LEAD_MS = 250

/** The events of the service that matter here. */
type ServiceEvent =
  | { type: 'session.updated' }
  | { type: 'input_audio_buffer.speech_started'; audio_start_ms: number }
  | { type: 'input_audio_buffer.speech_stopped'; audio_end_ms: number }
  | { type: 'response.output_audio.delta' | 'response.output_audio_transcript.delta' | 'response.output_text.delta'; delta: string }
  | { type: 'response.created'; response: { metadata: Record<string, string> | null } }
  | { type: 'response.done'; response: { status: string; output: ({ type: 'message' } | { type: 'function_call'; call_id: string; name: string; arguments: string })[] } }
  | { type: 'error'; error: { type: string; code: string | null } }

/** One request often holds several, and the model may stop at the first. This answer is for the calls it holds: its words go nowhere. */
const leftovers = {
  output_modalities: ['text'],
  metadata: { silent: 'yes' },
  instructions: 'If the last sentence of the driver asked for something else that is not done yet, call the tool for it now. Never repeat a call. Otherwise write "ok".',
}

export type Screen = { event(event: AssistantEvent): void; sound(sound: Uint8Array): void; close(): void }

/** One exchange with the driver: what the screen says on one side, the service on the other. */
export function createExchange(service: Service, screen: Screen) {
  const recording = new Recording()
  /** What came before the service was ready. */
  const waiting: string[] = []
  let socket: WebSocket | undefined
  let ready = false
  let over = false
  let turns = 0
  let answer = ''
  let silent = false
  let words: ReturnType<typeof followWords> | undefined

  const limit = setTimeout(() => fail('limit'), LONGEST_EXCHANGE_MS)
  let patience: ReturnType<typeof setTimeout> | undefined

  function close() {
    if (over) return
    over = true
    clearTimeout(limit)
    clearTimeout(patience)
    words?.drop()
    socket?.close()
    screen.close()
  }

  function fail(problem: AssistantProblem) {
    if (over) return
    screen.event({ type: 'problem', problem })
    close()
  }

  function send(message: object) {
    const text = JSON.stringify(message)
    if (ready) socket!.send(text)
    else waiting.push(text)
  }

  function answerNow(response: object = {}) {
    if (++turns > MOST_TURNS) return fail('limit')
    send({ type: 'response.create', response })
  }

  /** Never got in: is it the network or the key? */
  async function explain() {
    const state = await checkService(service)
    fail(state === 'ready' ? 'failed' : state)
  }

  function start({ instructions, tools, aloud }: Extract<AssistantRequest, { type: 'start' }>) {
    if (!service.key) return fail('notConfigured')
    const format = { type: 'audio/pcm', rate: ASSISTANT_SAMPLE_RATE }
    const session = {
      type: 'realtime',
      instructions,
      tools: tools.map(tool => ({ type: 'function', ...tool })),
      output_modalities: [aloud ? 'audio' : 'text'],
      max_output_tokens: LONGEST_ANSWER_TOKENS,
      audio: {
        input: { format, noise_reduction: { type: 'far_field' }, turn_detection: { type: 'semantic_vad', eagerness: 'high' } },
        output: { format, voice: service.voice },
      },
    }
    socket = new WebSocket(`${service.url.replace('http', 'ws')}/realtime?model=${service.model}`, { headers: authorization(service) })
    patience = setTimeout(() => fail('offline'), CONNECT_TIMEOUT_MS)
    socket.onopen = () => socket!.send(JSON.stringify({ type: 'session.update', session }))
    socket.onmessage = ({ data }) => receive(JSON.parse(data as string) as ServiceEvent)
    socket.onclose = () => void (over || (ready ? fail('failed') : explain()))
  }

  function receive(event: ServiceEvent) {
    switch (event.type) {
      case 'session.updated':
        clearTimeout(patience)
        ready = true
        screen.event({ type: 'ready' })
        return waiting.splice(0).forEach(text => socket!.send(text))
      case 'input_audio_buffer.speech_started':
        words?.drop()
        words = followWords(service, recording, event.audio_start_ms - LEAD_MS, (text, final) => void (over || screen.event({ type: 'heard', text, final })))
        return screen.event({ type: 'speech', speaking: true })
      case 'input_audio_buffer.speech_stopped':
        if (++turns > MOST_TURNS) return fail('limit')
        words?.finish(event.audio_end_ms)
        return screen.event({ type: 'speech', speaking: false })
      case 'response.created':
        answer = ''
        silent = event.response.metadata?.silent === 'yes'
        return
      case 'response.output_audio.delta':
        return screen.sound(Buffer.from(event.delta, 'base64'))
      case 'response.output_audio_transcript.delta':
      case 'response.output_text.delta':
        if (silent) return
        answer += event.delta
        return screen.event({ type: 'said', text: answer })
      case 'response.done': {
        const { status, output } = event.response
        // The driver went on speaking: another answer is on its way.
        if (status === 'cancelled') return
        if (status === 'failed') return fail('failed')
        const calls = output.flatMap(item => (item.type === 'function_call' ? { id: item.call_id, name: item.name, args: item.arguments } : []))
        if (calls.length) return screen.event({ type: 'calls', calls })
        return silent ? undefined : screen.event({ type: 'replied' })
      }
      case 'error':
        // Once ready, an error is about one message: the exchange goes on.
        if (!ready) fail(event.error.code === 'model_not_found' || event.error.code === 'invalid_api_key' ? 'refused' : 'failed')
    }
  }

  return {
    request(request: AssistantRequest) {
      switch (request.type) {
        case 'start':
          return socket ? undefined : start(request)
        case 'text':
          send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text: request.text }] } })
          return answerNow()
        case 'results':
          for (const { id, output } of request.results) send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: id, output } })
          answerNow(request.reply ? {} : leftovers)
      }
    },
    sound(sound: Uint8Array) {
      if (recording.duration > LONGEST_SOUND_MS) return fail('limit')
      recording.add(sound)
      send({ type: 'input_audio_buffer.append', audio: Buffer.from(sound).toString('base64') })
    },
    close,
  }
}
