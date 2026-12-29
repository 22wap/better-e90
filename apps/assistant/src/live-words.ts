import type { Recording } from './recording'
import { authorization, giveUpOn, type Service } from './service'

const EVERY_MS = 350
/** The longer the sentence, the less often: this share of what was already heard. */
const EVERY_SHARE = 1 / 5
/** Shorter than this, the model makes words up. */
const SHORTEST_MS = 950
/** Nobody reads a longer one while it is said. Its final words still come. */
const LONGEST_LIVE_MS = 15_000
const TIMEOUT_MS = 6000

const isModelGone = async (response: Response) =>
  response.status === 404 || ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code === 'model_not_found'

async function transcribe(service: Service, sound: Uint8Array<ArrayBuffer>, signal: AbortSignal): Promise<string> {
  const [model] = service.transcriptionModels
  if (!model) throw new Error('No transcription model left')
  const form = new FormData()
  form.set('file', new File([sound], 'sentence.wav', { type: 'audio/wav' }))
  form.set('model', model)
  form.set(model.startsWith('gpt-4o') ? 'language' : 'languages[]', 'fr')
  const response = await fetch(`${service.url}/audio/transcriptions`, { method: 'POST', headers: authorization(service), body: form, signal })
  if (response.ok) return ((await response.json()) as { text: string }).text.trim()
  if (!(await isModelGone(response))) throw new Error(`Transcription refused: ${response.status}`)
  giveUpOn(service, model)
  return transcribe(service, sound, signal)
}

/** What a breath or a gust becomes, sometimes in another alphabet. */
const isReadable = (text: string) => /\p{L}/u.test(text) && !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text)

/** A sentence that is not over has no end yet, whatever the model believes. */
const unfinished = (text: string) => text.replace(/[\s.!?…]+$/, '')

/**
 * The words of a sentence while it is being said: all of it is transcribed again and again, so that each word has the whole sentence to be
 * understood with. It bills at most about six times the sound of the sentence, a third of a cent for ten seconds.
 */
export function followWords(service: Service, recording: Recording, from: number, heard: (text: string, final: boolean) => void) {
  const live = new AbortController()

  async function listen() {
    let last = from
    while (!live.signal.aborted && recording.duration - from < LONGEST_LIVE_MS) {
      const { duration } = recording
      if (duration - from >= SHORTEST_MS && duration - last >= Math.max(EVERY_MS, EVERY_SHARE * (last - from))) {
        last = duration
        const text = await transcribe(service, recording.wav(from), live.signal)
        if (!live.signal.aborted && isReadable(text)) heard(unfinished(text), false)
      } else await Bun.sleep(40)
    }
  }
  // The final words come on their own way: a hole on the road must not lose them.
  listen().catch(() => {})

  return {
    /** The sentence is over: its final words. */
    finish(to: number) {
      live.abort()
      transcribe(service, recording.wav(from, to), AbortSignal.timeout(TIMEOUT_MS)).then(
        text => void (isReadable(text) && heard(text, true)),
        () => {},
      )
    },
    drop: () => live.abort(),
  }
}
