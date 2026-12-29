/** What TinyASR hears. Times are in seconds of sound since the beginning. */
export type Word = { text: string; start: number; end: number; join?: boolean }
export type Hearing =
  /** Final words, to add to those before: the sentence is over, or very long. */
  | { type: 'commit'; words: readonly Word[] }
  /** Words that may still change: they replace the last ones. `tail` is the newest, heard with less care. */
  | { type: 'partial'; open: readonly Word[]; tail: readonly Word[] }
  /** Its opinion on a pause, that the French model does not have. */
  | { type: 'eou' }

/** The functions of its C interface that serve here: https://github.com/dkaraush/tinyasr/blob/main/include/tinyasr.h */
type Library = {
  memory: WebAssembly.Memory
  tinyasr_alloc(size: number): number
  tinyasr_dealloc(at: number, size: number): void
  tinyasr_clock(): number
  tinyasr_load(model: number, modelSize: number, voice: number, voiceSize: number, error: number, errorSize: number): number
  tinyasr_session_new(models: number, language: number, clock: number, beam: number, sparing: number, error: number, errorSize: number): number
  tinyasr_session_set_context(session: number, title: number, description: number, caption: number, score: number): void
  tinyasr_session_push(session: number, samples: number, count: number): number
  tinyasr_session_finish(session: number): number
  tinyasr_session_free(session: number): void
}

export const SAMPLE_RATE = 16_000
const ERROR_BYTES = 256
/** How many ways to read a sentence are followed at once. */
const BEAM = 4
/** Fewer second readings while one speaks: the same words, sooner on a slow processor. */
const SPARING = 1

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export type Session = { hear(samples: Float32Array): Hearing[]; /** Nothing more is coming. */ finish(): Hearing[]; close(): void }
/** `words`: those to expect, that nobody would guess. */
export type Recognizer = { listen(words: string): Session }

export function createRecognizer(module: WebAssembly.Module, model: Uint8Array, voice: Uint8Array): Recognizer {
  const library = new WebAssembly.Instance(module, { env: { now: () => performance.now() / 1000 } }).exports as unknown as Library
  const { tinyasr_alloc: allocate, tinyasr_dealloc: release } = library

  /** Lends bytes to the library for one call. */
  function lend<Result>(bytes: Uint8Array, use: (at: number) => Result) {
    const at = allocate(bytes.length)
    new Uint8Array(library.memory.buffer).set(bytes, at)
    const result = use(at)
    release(at, bytes.length)
    return result
  }
  const lendText = <Result>(text: string, use: (at: number) => Result) => lend(encoder.encode(`${text}\0`), use)
  function read(at: number) {
    const bytes = new Uint8Array(library.memory.buffer)
    return decoder.decode(bytes.subarray(at, bytes.indexOf(0, at)))
  }
  const orThrow = (make: (error: number) => number) =>
    lend(new Uint8Array(ERROR_BYTES), error => {
      const made = make(error)
      if (!made) throw new Error(read(error))
      return made
    })

  const models = orThrow(error => lend(model, m => lend(voice, v => library.tinyasr_load(m, model.length, v, voice.length, error, ERROR_BYTES))))

  return {
    listen(words) {
      const session = orThrow(error => lendText('fr', language => library.tinyasr_session_new(models, language, library.tinyasr_clock(), BEAM, SPARING, error, ERROR_BYTES)))
      lendText(words, title => library.tinyasr_session_set_context(session, title, 0, 0, 0))
      const hearings = (at: number) => JSON.parse(read(at)) as Hearing[]
      return {
        hear: samples =>
          lend(new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), at => hearings(library.tinyasr_session_push(session, at, samples.length))),
        finish: () => hearings(library.tinyasr_session_finish(session)),
        close: () => library.tinyasr_session_free(session),
      }
    },
  }
}
