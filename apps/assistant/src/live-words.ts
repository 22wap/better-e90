import type { Recording } from './recording'
import { authorization, type Service } from './service'

const EVERY_MS = 350
/** Shorter than this, the model makes words up. */
const SHORTEST_MS = 950
const TIMEOUT_MS = 6000

async function transcribe({ transcriptionModel: model, ...service }: Service, sound: Uint8Array<ArrayBuffer>, signal: AbortSignal) {
  const form = new FormData()
  form.set('file', new File([sound], 'sentence.wav', { type: 'audio/wav' }))
  form.set('model', model)
  form.set(model.startsWith('gpt-4o') ? 'language' : 'languages[]', 'fr')
  const headers = authorization({ transcriptionModel: model, ...service })
  const response = await fetch(`${service.url}/audio/transcriptions`, { method: 'POST', headers, body: form, signal })
  if (!response.ok) throw new Error(`Transcription refused: ${response.status}`)
  return ((await response.json()) as { text: string }).text.trim()
}

/** What a breath or a gust becomes, sometimes in another alphabet. */
const isReadable = (text: string) => /\p{L}/u.test(text) && !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text)

/** A sentence that is not over has no end yet, whatever the model believes. */
const unfinished = (text: string) => text.replace(/[\s.!?…]+$/, '')

/**
 * The words of a sentence while it is being said: all of it is transcribed again and again, the next time as soon as the last one is back.
 * A few cents an hour of speech, and each word has the whole sentence to be understood with.
 */
export function followWords(service: Service, recording: Recording, from: number, heard: (text: string, final: boolean) => void) {
  const live = new AbortController()

  async function listen() {
    let last = 0
    while (!live.signal.aborted) {
      const { duration } = recording
      if (duration - from >= SHORTEST_MS && duration - last >= EVERY_MS) {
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
