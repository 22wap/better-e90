/**
 * Between the screen and the relay of its assistant: one WebSocket for one exchange, on `/exchange`.
 * Binary frames are sound, both ways: PCM, 16 bits, mono, `ASSISTANT_SAMPLE_RATE`.
 */
export const ASSISTANT_SAMPLE_RATE = 24_000
export const ASSISTANT_PORT = 4200

/** Something the screen can do or tell. `parameters` is a JSON schema. */
export type AssistantTool = { name: string; description: string; parameters: Readonly<Record<string, unknown>> }
/** `args` is JSON, as the model wrote it. */
export type AssistantCall = { id: string; name: string; args: string }

export type AssistantRequest =
  /** First, and once. Sound may follow at once: it waits for the assistant to be there. */
  | { type: 'start'; instructions: string; tools: readonly AssistantTool[]; /** Answer aloud. */ aloud: boolean }
  /** Written instead of said. */
  | { type: 'text'; text: string }
  /** What the calls gave. `reply`: the assistant has something to say about it. Otherwise it only makes the calls it forgot, if any. */
  | { type: 'results'; results: readonly { id: string; output: string }[]; reply: boolean }

/**
 * - notConfigured: the relay has no key
 * - offline: the service cannot be reached
 * - refused: the service does not want this key or this model
 * - failed: it broke on the way
 * - limit: the exchange lasted too long, or there are too many: at once, this hour or today
 */
export type AssistantProblem = 'notConfigured' | 'offline' | 'refused' | 'failed' | 'limit'

export type AssistantEvent =
  /** The service is there. */
  | { type: 'ready' }
  /** The driver starts or stops speaking. */
  | { type: 'speech'; speaking: boolean }
  /** All the words of this turn so far: the last ones may still change until `final`. */
  | { type: 'heard'; text: string; final: boolean }
  /** All of the answer so far. */
  | { type: 'said'; text: string }
  | { type: 'calls'; calls: readonly AssistantCall[] }
  /** The answer is complete; its sound may still be playing. */
  | { type: 'replied' }
  | { type: 'problem'; problem: AssistantProblem }

/** What `GET /status` answers. `transcriptionModel`: the one that writes the words of the driver, null when the service refuses them all. */
export type AssistantStatus = {
  state: 'ready' | Extract<AssistantProblem, 'notConfigured' | 'offline' | 'refused'>
  model: string
  transcriptionModel: string | null
}
