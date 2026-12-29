import { createDictation, type Heard } from './dictation'
import { createResampler } from './resample'
import { createRecognizer } from './tinyasr'

/** `listen` starts an exchange, known by its number: the words to expect, and where the files of the engine are. */
export type Asked = { listen: string; exchange: number; base: string } | { sound: ArrayBuffer } | { finish: 'again' | 'now' } | { rest: true }
export type Told = { exchange: number } & (Heard | { failed: true })

/** The faster one asks more of the browser, for the same words. */
const ENGINES = ['tinyasr-relaxed.wasm', 'tinyasr.wasm']

async function load(base: string) {
  const file = async (name: string) => {
    const response = await fetch(base + name)
    if (!response.ok) throw new Error(`No ${name}: ${response.status}`)
    return new Uint8Array(await response.arrayBuffer())
  }
  const engine = (name: string) => file(name).then(bytes => WebAssembly.compile(bytes))
  const [module, model, voice] = await Promise.all([
    engine(ENGINES[0]!).catch(() => engine(ENGINES[1]!)),
    file('fr-de.tzf'),
    file('silero_vad.onnx'),
  ])
  return createRecognizer(module, model, voice)
}

let recognizer: ReturnType<typeof load> | undefined
let dictation: ReturnType<typeof createDictation> | undefined
let resample = createResampler()
let exchange = 0

const tell = (told: Heard | { failed: true }) => self.postMessage({ exchange, ...told } satisfies Told)

/** One after the other: what is said while the engine loads waits for it. */
async function answer(asked: Asked) {
  if ('listen' in asked) {
    ;({ exchange } = asked)
    recognizer ??= load(asked.base)
    dictation = createDictation(await recognizer, asked.listen, tell)
    resample = createResampler()
  } else if ('sound' in asked) dictation?.hear(resample(new Int16Array(asked.sound)))
  else if ('finish' in asked) dictation?.finish(asked.finish === 'again')
  else {
    dictation?.close()
    dictation = undefined
  }
}

let last = Promise.resolve()
self.addEventListener('message', ({ data }: MessageEvent<Asked>) => {
  last = last.then(() => answer(data)).catch(() => tell({ failed: true }))
})
